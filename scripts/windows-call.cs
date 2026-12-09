using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

// Windows supplies one WM_HOTKEY event per physical press with MOD_NOREPEAT.
internal static class CallShortcutWindow {
    [StructLayout(LayoutKind.Sequential)] struct Message {
        public IntPtr hwnd; public uint type; public UIntPtr wParam; public IntPtr lParam;
        public uint time; public int x,y; public uint reserved;
    }
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr window,int id,uint modifiers,uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr window,int id);
    [DllImport("user32.dll", EntryPoint="GetMessageW")] static extern int GetMessage(out Message msg,IntPtr window,uint min,uint max);
    public static int Run(uint modifiers,uint key) {
        if (!RegisterHotKey(IntPtr.Zero,1,modifiers | 0x4000,key)) return 2;
        try {
            Console.WriteLine("READY");
            Message msg;
            while (GetMessage(out msg,IntPtr.Zero,0,0)>0)
                if (msg.type==0x312 && msg.wParam.ToUInt64()==1) Console.WriteLine("PRESS");
        } finally { UnregisterHotKey(IntPtr.Zero,1); }
        return 0;
    }
}
public static class WindowPlayback {
    // AUDIOCLIENT_ACTIVATION_PARAMS { PROCESS_LOOPBACK, pid, INCLUDE_TARGET_PROCESS_TREE }
    [StructLayout(LayoutKind.Sequential)] struct Blob { public int length; public IntPtr data; }
    [StructLayout(LayoutKind.Explicit)] struct Variant { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public Blob blob; }
    [StructLayout(LayoutKind.Sequential, Pack=2)] struct WaveFormat {
        public ushort format, channels; public uint rate, bytesPerSecond; public ushort align,bits,extra;
    }
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
    [DllImport("Mmdevapi.dll", CharSet=CharSet.Unicode, PreserveSig=true)]
    static extern int ActivateAudioInterfaceAsync(string path,ref Guid iid,ref Variant options,IDone done,out IOperation op);
    [ComImport,Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IOperation { [PreserveSig] int GetActivateResult(out int hr,[MarshalAs(UnmanagedType.IUnknown)] out object result); }
    [ComVisible(true),Guid("41D949AB-9862-444A-80F6-C261334DA5EB"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IDone { [PreserveSig] int ActivateCompleted(IOperation operation); }
    [ComVisible(true),Guid("94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IAgileObject {}
    [ComVisible(true),ClassInterface(ClassInterfaceType.None)]
    public class Activation : IDone, IAgileObject {
        public ManualResetEvent ready = new ManualResetEvent(false); public object result; public int hr;
        public int ActivateCompleted(IOperation op) { try { int err=op.GetActivateResult(out hr,out result); if(err<0)hr=err; } finally { ready.Set(); } return 0; }
    }
    [ComImport,Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioClient {
        [PreserveSig] int Initialize(int mode,uint flags,long duration,long period,ref WaveFormat format,IntPtr session);
        void GetBufferSize(out uint frames); void GetStreamLatency(out long latency); void GetCurrentPadding(out uint padding);
        void IsFormatSupported(); void GetMixFormat(); void GetDevicePeriod();
        [PreserveSig] int Start(); [PreserveSig] int Stop(); void Reset();
        [PreserveSig] int SetEventHandle(IntPtr handle);
        [PreserveSig] int GetService(ref Guid iid,[MarshalAs(UnmanagedType.IUnknown)] out object service);
    }
    [ComImport,Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICapture {
        [PreserveSig] int GetBuffer(out IntPtr data,out uint frames,out uint flags,out ulong position,out ulong qpc);
        [PreserveSig] int ReleaseBuffer(uint frames); [PreserveSig] int GetNextPacketSize(out uint frames);
    }
    static void Check(int hr,string method) { if(hr<0) throw new COMException(method,hr); }
    public static int Run(long hwnd,uint host) {
        uint pid; var window=new IntPtr(hwnd);
        if (GetWindowThreadProcessId(window,out pid)==0 || pid==0 || pid==host) return 2;
        using (var process=Process.GetProcessById((int)pid)) {
            // Hold a handle to the selected process so PID reuse cannot bind a different program.
            var handle=process.Handle;
            IntPtr data=Marshal.AllocHGlobal(12);
            var activation=new Activation(); IOperation op; var iid=typeof(IAudioClient).GUID;
            try {
                Marshal.WriteInt32(data,0,1); Marshal.WriteInt32(data,4,(int)pid); Marshal.WriteInt32(data,8,0);
                var variant=new Variant { vt=65, blob=new Blob { length=12, data=data } };
                Check(ActivateAudioInterfaceAsync(@"VAD\Process_Loopback", ref iid, ref variant, activation, out op),"ActivateAudioInterfaceAsync");
                if(!activation.ready.WaitOne(5000)) return 3;
                Check(activation.hr,"activation.hr");
            } finally { Marshal.FreeHGlobal(data); }
            var client=(IAudioClient)activation.result;
            var format=new WaveFormat {format=1,channels=2,rate=48000,bytesPerSecond=192000,align=4,bits=16};
            Check(client.Initialize(0,0x00020000|0x00040000|0x80000000,0,0,ref format,IntPtr.Zero),"client.Initialize");
            using(var signal=new AutoResetEvent(false)) {
                Check(client.SetEventHandle(signal.SafeWaitHandle.DangerousGetHandle()),"client.SetEventHandle");
                object service; iid=typeof(ICapture).GUID; Check(client.GetService(ref iid,out service),"client.GetService"); var capture=(ICapture)service;
                Check(client.Start(),"client.Start");
                try {
                    Console.Error.WriteLine("READY");
                    var output=Console.OpenStandardOutput(); byte[] block=new byte[8192]; uint current;
                    while(!process.HasExited && GetWindowThreadProcessId(window,out current)!=0 && current==pid) {
                        if(!signal.WaitOne(100)) continue;
                        uint size; Check(capture.GetNextPacketSize(out size),"capture.GetNextPacketSize");
                        while(size>0) {
                            IntPtr audio; uint frames,flags; ulong position,qpc;
                            Check(capture.GetBuffer(out audio,out frames,out flags,out position,out qpc),"capture.GetBuffer");
                            int bytes=checked((int)frames*4);
                            try {
                                if(block.Length<bytes) block=new byte[bytes];
                                if((flags & 2)!=0) Array.Clear(block,0,bytes); else Marshal.Copy(audio,block,0,bytes);
                            } finally { Check(capture.ReleaseBuffer(frames),"capture.ReleaseBuffer"); }
                            output.Write(block,0,bytes);
                            Check(capture.GetNextPacketSize(out size),"capture.GetNextPacketSize");
                        }
                    }
                } finally { client.Stop(); }
            }
            GC.KeepAlive(op); GC.KeepAlive(activation);
        }
        return 0;
    }
}

