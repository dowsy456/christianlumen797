# Shared 2026.12.08-1 · Call Audio, Reactions and Emoji Favorites

Prepared December 08, 2026 at 7:50:00 PM EST (2026-12-09T00:50:00Z). Shared asset revision `20261208-calls-reactions-1`. Windows host `2.10.1` and Android host `2026.12.07` load these changes through the existing shared updater.

## Call controls

- In a room's active-call preview, the green handset in the join-controls row becomes **Move Call Here** when your account has a transferable call on another device. It uses the regular **Join Call** button's handset, height, color and centered alignment, with rounded corners on both sides. Hover or focus shows the action name. On a phone, tap that same single button. The microphone-test arrow is available only for an ordinary join. During a transfer the control is busy and labeled **Moving Call…**. A camera or screen share on the original device disables transfer and shows **Stop Sharing on the Other Device**. The existing transfer checks still require a signed-in account with its credential and a browser with secure cryptography. The control goes away when the preview closes or the call is joined.
- In an active call, open the arrow beside the headphones in the call panel or sidebar dock. **Lower Music During Speech** is below **Output Volume**. Turning it on measures incoming microphone audio after taking each person's playback volume into account. Stronger voices lower Music farther. A short hold covers the gaps between words and a slower fade brings Music back. Muted participants, screen audio and your own microphone do not trigger it. Deafening, switching the setting off or leaving the call restores your chosen Music level. The saved volume slider stays at the level you set. The existing output menu closes with an outside click/tap or Escape. The speech option is hidden outside a joined call.
- Call setup retries recoverable signaling failures, keeps independent STUN routes available when Metered fails, and primes the effects audio during the join gesture. Restoring playback after an audio interruption works independently of other participants. The owner's relay choices and production activation steps are in [Calling](CALLING.md#automatic-backup-when-metered-is-unavailable).

## Message reactions

- Open a regular message's action menu by right-clicking it on desktop or tapping its options button on a phone. **React** opens the same picker used by the composer's Emoji button, anchored to the selected message and kept inside the viewport. The heading reads **React**. A Stickers button immediately left of the single X shows your sticker collection. In sticker mode that button becomes **Emoji**. Switching keeps the popup at the message. **Search Stickers** filters the collection, with **Loading Stickers…**, **No Matching Stickers**, or **No Saved Stickers** when applicable. Only the ordinary composer Stickers picker has the upload button.
- Choose one emoji or sticker to toggle it on the target message and dismiss the picker. The composer draft stays in place. X, an outside click/tap, Escape or Android Back dismisses the picker without choosing. Closing a nested picker returns to the surrounding results. A deleted or unavailable target closes its picker. Signed-in room membership and an eligible message are required. System messages, deleted messages and loading placeholders have no React action.
- Each chip sits below the message with a rounded outline, the reaction and a count. Your active reaction uses the selected color. Click or tap a chip to add or remove your own vote. Hover or touch-and-hold to see who reacted. Both emoji and sticker artwork use an 18 × 18 CSS-pixel slot. GIFs animate and supported video stickers loop silently. A cold sticker can show the sticker glyph while the artwork loads. The chip/count changes before the database acknowledgement. Remote changes update that part of the message in place. A rejected vote rolls back and shows **Could Not Update Reaction**.
- In either the composer Emoji picker or the emoji side of React, the first category is the **Favorite Emojis** star. Right-click an emoji, or touch and hold it on a phone, to choose **Favorite** above **Copy**. A favorite instead shows **Unfavorite** with the filled saved-sticker star. Select the star to view favorites. Both pickers start on favorites whenever the signed-in account has any, and otherwise start on Faces. An empty favorites category reads **No Favorite Emojis**. **Search Emoji** searches every emoji category. Favorites sync for the account and are cached locally.

## Typography

The signed-in app's default interface text now uses the same semibold face as the Output Device selection. The regular weight in older labels, room previews, searches and popup copy was replaced at its source. The reference controls render as Segoe UI Semibold on Windows. Other platforms use the semibold face from the app's existing platform font stack. Dedicated code, editor, sign-in, game and emoji font families retain their separate styling.

## Earlier Release

# Shared 2026.12.07-4 | Popup text selection

Built December 7 at 10:04:17 p.m. Eastern (2026-12-08T03:04:17Z). Windows 2.10.1 and Android 2026.12.07 use this shared update.

When a popup opens, its title, instructions, names, buttons, results and status text resist drag selection. This includes Clear Messages from a room's menu and the room toolbar's Pinned and Saved Messages, as well as composer popups such as Create Poll, Stickers and Voice Message. The rule applies on desktop and touch layouts. Editable fields retain normal caret placement, selection and editing. Existing actions, wording and dismissal controls are preserved.

Publish the extracted contents of chat.zip directly to the shared repository root. Upload the 23 loose files together and each complete top-level folder separately. No native release, backend deployment or admin edit is required.

Chrome checks at 1440 and 390 pixels dragged across the Clear Messages title and body, checked for an empty selection and exercised popup editing, dismissal and the Pinned/Saved empty states. Seven Windows migration-policy tests passed. No physical phone, native replacement or antivirus scan was used for this CSS release.

Upload audit counts: loose root 23, activities 21, activity-modules 9, android 19, assets 16, backend 8, call-modules 20, css 45, desktop 100, js 93, music 14, scripts 7, tests 98, tests-music 7, tests-release 63 and vendor 3.

## Earlier release

# Shared 2026.12.07-3 · Anchored confirmations and empty message lists

Built December 7, 2026 at 9:58:25 p.m. Eastern. Windows 2.10.1 and Android 2026.12.07 use the shared update.

- In a room's sidebar menu, Clear Messages opens against the selected room row. In the Admin Panel it opens against that room's Clear button. The popup asks which room's unpinned messages to clear. Only Clear confirms.
- Delete Room in the Admin Panel opens against the selected room's Delete button. Delete HTML File opens against the file's options button. Delete Sticker opens against its tile in the picker or its Delete button in the sticker viewer.
- These confirmations use the existing anchored editor placement on desktop and phone, fitting below or above the control with viewport margins. The background stays undimmed. X, an outside tap, Escape or Android Back dismisses the confirmation. The action is disabled during submission. An anchor disappearing closes the popup.
- In the room toolbar's Pinned and Saved Messages popup, the Pinned and Saved tabs now use the same paragraph spacing, typography and muted color for No Pinned Messages and No Saved Messages. Neither label can be selected by dragging.

Publish the contents of chat.zip directly to the shared repository root, including hidden root files and every complete folder. No Windows or Android release uploads, backend deploy or admin edit are required.

## Earlier release

# Shared 2026.12.07-2 · December 7 corrections

| Screen and control | Appearance, behavior and conditions |
| --- | --- |
| **Poll footer · Add to Calendar** | In the ended poll’s footer, beside Final Results, hovering or keyboard-focusing Add to Calendar gives its letters the same glow and color as the adjacent vote count. It appears for the poll author with one winning answer and at least one vote. Click or tap to choose a date. The picker’s X cancels. Once the note exists, View Note opens it and uses the same glow. |
| **Message · emoji reaction** | Hover or keyboard-focus the emoji/count pill below a message to see Reacted above the reactors’ avatars and display names, in the existing people-tooltip layout. A single reactor appears, including yourself. The list follows changes to that emoji. Moving away or pressing Escape dismisses it. On touch, hold the pill to inspect and tap outside to dismiss. A short tap toggles your reaction. |
| **Room toolbar · Pinned and Saved Messages → Saved** | Each saved item shows the room name above the message preview. To its right are the same compact, stacked controls as Pinned, with Jump above Unsave. Jump checks access and takes you to the original. Unsave removes that item from your private list and keeps the popup open. The last removal shows No Saved Messages. Each action is disabled while its request runs. The popup’s X dismisses it. Phone and desktop use the same order. |
| **Live clock · Set Timer → Clock Time** | Eastern Time sits above Hour, Minute and Second as before. Dragging, double-clicking or touch-selecting the label leaves it unselected. The input fields remain editable. Choosing Duration hides the clock-time fields and label. Start applies the timer and X dismisses the popup. |
| **Room composer · camera removal** | The direct Take a Photo control, its More Tools entry and the capture/retake dialog have been removed at every width. Upload File still opens the existing file picker. The separate Camera tool and camera sharing in calls retain their controls. |
| **Room history · Back to My Place** | After a message jump leaves your reading position, the return button appears in the existing chat overlay. Click or tap it to restore the previous position. Scrolling back there yourself dismisses it automatically, including at the original bottom of the room. The same behavior applies to a mouse wheel, trackpad and touch scrolling. |
| **Profile pictures** | On desktop, hover or keyboard-focus the face. Where its own display name is already visible, the face has no tooltip. An avatar-only identity, such as a reader in Seen By, shows that person’s display name in its original case. The associated name belongs to that face; a different author or reader elsewhere in the message supplies no context for it. Mouse leave or blur dismisses the name. Tapping a profile action still opens that profile. Its accessible name remains available to assistive technology. |
| **Calendar Note · Accept and Decline** | In Calendar and shared note cards, the selected Decline pill shows an X immediately to the left of Decline. Selected Accept shows the check beside Accept. The inactive choice shows only its label. Clicking or tapping the other choice moves the selected state; expired attendance keeps the saved mark and existing read-only behavior. |

## Earlier guide and shared controls

# Shared 2026.12.07-1 · Windows 2.10.1 · Android 2026.12.07

## Profile pictures, input fields and zoom

- A profile picture shows the person’s display name on hover or keyboard focus when its visible context omits that name. Poll Votes, message authors and labeled replies normally already show the name. An avatar-only Seen By indicator shows the reader’s name in its original case. The profile action has the accessible name “Open Profile for {Name}”. Hover adds a narrow wallpaper-accent ring at the photo edge. Reduced Motion disables the transition. Click or tap the picture to open its existing profile.
- Music → Edit Playlist shows “Playlist Name” when Name is empty. Track editors show “Track Title”, “Artist Name” and “Album Title”. Existing values stay in their fields. The existing Save, Create or Upload action commits the form. X dismisses it. Blank profile, tab, playback speed, sticker and image-tool fields use the field's purpose. Empty poll duration units show “0”.
- In the image and video viewers, use the wheel or keyboard plus and minus to zoom, drag to pan, and press the existing percentage control to reset. On touchscreens use two fingers. A focused call camera or screen tile uses the same gestures and its own reset badge. Document viewers accept a pinch, Ctrl/Command plus wheel, or plus/minus keys when the document has focus. Each viewer owns its own zoom up to 2,000%.

## Feature guide specifications

The following briefs document the guide features retained in this release. The December 7 corrections above supersede their original interaction descriptions. The page numbers refer to the Six-Person Edition of the supplied guide. See [validation](VALIDATION.md) for the checks completed on this build and the conditions that need deployed services or physical devices.

### Edit an HTML Title in Place · p. 5

**Placement** In HTML Hub, open a saved card’s existing options menu and choose Edit Title. Show the action only to the uploader or Vinny. Close that menu and anchor the editor to the same card’s options button, including after a right-click or long press.

**Appearance** Keep the Hub visible at its current scroll position. Use the Poll Votes popup border, radius, shadow and opening motion, one selected text field and a primary Save button. Fit above or below the card within the visible phone viewport. While editing, expose only the popup’s X.

**Exact UI Text** “Edit Title”, “Save”, “Saving…”. Name the field “Title” accessibly and the X “Close Title Editor”. On validation failure, use “Enter a Valid Title” beside the field.

**Behavior and Conditions** Load the stored title and retain its existing 20-character validation. Enter saves once. X, Escape, Android Back or a tap outside cancels only this editor. Recheck permission on Save. Re-anchor by item ID after a list refresh, update a running activity’s title on success, and dismiss if the item disappears. Return focus to the same card after dismissal and keep the current filter. A successful save updates the card in place without a second success notice.

### Rename a Room from Its Menu · p. 6

**Placement** Right-click the room row or long-press it in the phone drawer. Keep the existing Edit → Name entry. After selection, attach the popup to that room row. Show Name only when the account can edit this room’s name.

**Appearance** Use the compact Edit Title popup treatment with a selected input. Put the existing settings-style switch on its own row directly underneath, visible only to the room manager. Use one Save button and one top-right X. Flip or shift inside the phone drawer as needed.

**Exact UI Text** “Edit Name”, “Save”, “Saving…”, “Allow Others to Edit”. Accessible names are “Room Name” for the input and “Close Name Editor” for the X. Use “Name Already in Use” for a collision.

**Behavior and Conditions** Retain the current name rules, stable room ID and separate name/icon permissions. A manager can save a permission-only change. Enter submits once. X, Escape, Back or outside tap abandons both fields. Recheck permissions and concurrent renames before writing. Keep the existing 20-character limit.

### Room Password Popups · p. 7

**Placement** Use the existing Password entry on a joined private room. Under Edit, replace Toggle Access with the action for the current state, Make Private or Make Public, visible only to managers. Access either menu from the room row by right-click or long press.

**Appearance** The read and entry forms share the compact room-name popup shell. Replace the menu, place the popup against the room row, and fit it inside the viewport. Give each form one X and one primary action.

**Exact UI Text** Read view uses “Room Password” and “Copy”. Legacy-only or missing values show “Password Unavailable” in place of the field and Copy. Entry view uses “Room Password” and “Make Private”. Feedback occupies the same button (“Copied”) or one inline error (“Copy Failed”, “Enter a Password”). Use “Close Room Password” as the X’s accessible name.

**Behavior and Conditions** Copy the exact stored password. Enter commits a valid new password only in the entry form. X, Escape, Back or outside tap dismisses before any write. Scope the read form to its room and close it if membership ends. Preserve the existing immediate Make Public action.

### Set Timer over the Live Clock · p. 8

**Placement** Open the existing Time Display, then use its Set Timer button. Keep the running clock underneath. Attach the popup to that button and keep the same entry point in the expanded clock.

**Appearance** Use the existing popup frame and the current timer’s numeric fields and AM/PM pair. Place the three fields in one row, AM/PM below, then one primary Start button. Keep the form inside the phone’s visible area above the keyboard. Show just the popup X until it closes.

**Exact UI Text** “Set Timer”, “Eastern Time”, “Hour”, “Minute”, “Second”, “AM”, “PM”, “Start”. Use the timezone as the field-group label. For a nonexistent daylight-saving time, use “Time Unavailable in Eastern Time”. Name the X “Close Set Timer”.

**Behavior and Conditions** Valid Start or Enter replaces the target and returns to the live countdown. Preserve existing next-day and daylight-saving calculations. X, Escape, Back or outside tap returns to the clock without changing its target. Clear Timer appears only on the clock when a timer exists.

### Confirm Permanent Deletions · p. 9

**Placement** Use Delete on a managed HTML card, the existing sticker Delete control for its creator or Vinny, or Delete in Admin Tools for a room. Route the applicable trigger to one confirmation using the shared Clear Messages dialog style.

**Appearance** Show a single compact modal with the affected item’s exact name, one red Delete button and one X. Keep its origin suspended so the Back key returns to it. Focus the X first. Use the same layout on phones. Suspend the parent’s close control while the confirmation is active.

**Exact UI Text** Use “Delete HTML File”, “Delete Sticker” or “Delete Room”. Under the item name show “Remove for Everyone?” for a file or sticker, or “Room and Its Data Will Be Removed” for a room. Use “Delete” on the button and “Close Confirmation” for the X.

**Behavior and Conditions** Wait for an explicit Delete. X, Back, Escape or backdrop dismisses the confirmation. Recheck the item, identity and permission at commit. Disable repeat submissions. Retain the existing file-cleanup retry if room deletion finishes only partially.

### Show HTML Upload Progress Once · p. 10

**Placement** Use HTML Hub → New HTML File, then Choose File and Add HTML. Keep the existing two-column Hub and its mobile layout. Apply the card change on Shared Files after a user pauses a saved activity.

**Appearance** Keep the filename on the file row. Use the existing disabled primary button as the sole visible upload percentage. Remove the separate progress row and the explanatory sentence above the fields. On library cards, keep the Paused pill and use the metadata row for the actual filename and size. Keep the live filename, paused status and upload status in separate roles even when a small screen wraps the row.

**Exact UI Text** “Title”, “HTML File”, “Choose File”, “No File Selected”, “Add HTML”, “Uploading {percent}%”, “Paused”. Use one failure status, “Upload Failed”. Preserve selected filenames exactly.

**Behavior and Conditions** Keep the current busy lock until upload completion. Announce progress from the same control without reading every percentage aloud. On an error, restore Add HTML and keep the title and file available for retry. A resumed card loses its Paused pill.

### Simplify the Sticker Editor · p. 11

**Placement** Use the current Create Sticker action after selecting supported media in the room picker or media viewer. Keep the existing full editor for image framing and video trimming.

**Appearance** Keep the preview, current dark or wallpaper-tinted controls, title and one X. Remove the instructional subtitle and drag badge. Collapse the empty status region. Use its space only for actual working or error feedback. On phones keep controls below the preview in the same order.

**Exact UI Text** “Create Sticker”, “Name”, “Zoom”, “Start”, “End”, “Create”. For video show “{duration} / 5.00 s” once beside the trim controls and “No Audio” once. For GIF, keep the animation preview. X name “Close Sticker Editor”. For a missing name use “Enter a Name”. For failed export use “Could Not Create Sticker”.

**Behavior and Conditions** Show trim controls only for video. Keep the current GIF behavior that hides crop controls and preserves the animation. Show a missing-name error beside Name. During export show one progress status. On failure show one inline error and restore Create with the draft intact.

### Trim Repeated Composer Instructions · p. 12

**Placement** Keep Room Activities on the room’s existing Activities control or its responsive More placement. Keep Ping Room Members attached to an active @ token in the same room’s composer.

**Appearance** Remove the invitation line from the activities popup and align its existing title, icon and single X like Stickers. In the ping box remove the instruction and query echo. Keep the existing file-box header, count position, member avatars, opening and closing motion, and single X.

**Exact UI Text** “Room Activities”, “Ping Room Members”, “1 Match”, “{n} Matches”. Replace an empty list and its count with “No Matching Members” for a query or “No Other Members” before typing. Keep member handles and game names as supplied. Retain the existing popup and box close icons, named “Close Room Activities” and “Close Ping Box”.

**Behavior and Conditions** Preserve any live participant indicators on game tiles. Selecting a member completes the mention and restores composer focus. Closing the activities popup performs no game action. Keep keyboard completion, tap selection and the existing responsive overflow behavior.

### Match the Search Labels · p. 13

**Placement** Edit the three existing inputs in place. Keep Home search inside Recent Links, sticker search in its popup and HTML search in the library list header. No additional search launcher is needed.

**Appearance** Keep the app’s existing search field, search icon, focus outline, colors, results placement and animation. Preserve each input’s current responsive width. Use the same wording for its placeholder and accessible name. An input with a visible placeholder needs no repeated hover label.

**Exact UI Text** “Search Recent Links”, “Search Stickers”, “Search Shared Files”. Use “No Matching Links”, “No Matching Stickers” and “No Matching Files” only after a nonempty query returns zero results.

**Behavior and Conditions** Only the field text and corresponding empty-result copy change. Keep link search scoped to joined rooms, current sticker collection filtering, and HTML title, filename and uploader matching. Keep the user’s search query, filenames, names and sticker titles in the casing they entered.

### Confirm Clear in Admin Tools · p. 14

**Placement** On the existing room row’s Clear action in Admin Tools, invoke the same confirmation as the room menu. Save the Admin Tools position. Use the existing confirmation modal because the operation permanently removes messages for the entire room. The same administrator restriction applies at commit.

**Appearance** Reuse the shared modal, danger button and heading. Present it in the existing modal slot. Give it one header X, one danger action and one line explaining the consequence. On exit, restore the prior Admin Tools list and the same row if it still exists.

**Exact UI Text** Heading “Clear Messages”. Consequence “Permanently Clear Unpinned Messages in {Room}?” with the stored room name. Action “Clear”. X name “Close Clear Messages”. After a successful clear, one toast “Unpinned Messages Cleared”. On failure use “Could Not Clear Messages”.

**Behavior and Conditions** Before confirming, Escape, Android Back and X all return without writing. One click submits once. Retain the pinned copies and the app’s normal attachment cleanup. A failed commit allows retry. The same confirmation opened from the room menu returns to the room.

### Sign-In and Read-Receipt Copy · p. 15

**Placement** Edit existing sign-in headings, create-account buttons, temporary progress states and the displayed latest-message receipt in place. Apply the same strings in the base markup and the runtime methods that replace them after navigation.

**Appearance** Keep GradeSort’s existing auth layout, button placement, field types and auth-specific notice. A signed-in read receipt keeps its current inline location and avatar order. No new panels, tooltips on auth screens, status badges or explanatory text are needed.

**Exact UI Text** Use “Sign In”, “Enter Password”, “Create Account”, “Use Default”, “Can’t Access Your Account?”, “Show Password”, “Hide Password” and “Signing In”. For the receipt label use “Seen By”. For each reader avatar, use “Open Profile for {Name}”. Preserve the user’s spelling in {Name}. The account creation explanation becomes “You’ll Receive a Password”

**Behavior and Conditions** Show busy wording once while a sign-in attempt is pending. Show the read-receipt label only when its normal reader-visibility condition is met. Match accessible names when the eye changes state.

### One Action per Playlist View · p. 16

**Placement** In the full playlist header, keep its existing primary Play control, permitted Edit control and overflow button. When that particular overflow opens, omit Play and Edit from its menu. Keep these actions available in the library card’s menu, where it is the route for a different view.

**Appearance** Retain the current header alignment, Music glyphs, menu animation and compact mobile layout. Close the menu on its existing outside-tap or keyboard path. Use one contiguous artwork/title target in the Music player for opening a playlist, so keyboard focus visits that destination once.

**Exact UI Text** Use “Play Playlist”, “Edit Playlist”, “Playlist Menu” and “Open Playlist” as the corresponding icon names. The merged artwork/title target shows its existing title and artist. Do not add another visible label or tooltip over the title.

**Behavior and Conditions** Build the menu from its origin, playback capability and edit permission. A Jam guest keeps the current disabled playback state and a viewer keeps their existing copy and other allowed actions. Track menus still apply to their specific recording. Keep the artwork’s own context menu available when it has distinct actions.

### Simplify the Bopl Menu · p. 17

**Placement** Change only the top-level launch menu, the settings header/exit and the live lobby status labels. Use the same game controls that currently launch local play, online play, Settings or Exit.

**Appearance** Keep the game’s illustrated buttons, outlines, focus treatment, touch sizing and layout. Delete the explanatory second line in each of the four launch buttons. Center the single label vertically in the existing target. Remove uppercase CSS transformation for these app-owned text nodes.

**Exact UI Text** Use “Local Practice”, “Online Game”, “Settings” and “Exit” in the launch menu. In settings use “Settings” and “Done”. Use “Local Game”, “Online Lobby”, “Online” and “Offline” for the corresponding status text. Game logos, player names and user-uploaded HTML keep their original lettering.

**Behavior and Conditions** Local Practice still opens the local lobby and its bots. Online Game continues through the existing room-backed lobby flow. Connectivity and mode changes update the corresponding label in place. Do not capitalize user content when inserting a player name into a live view.

### Room Drafts · p. 18

**Placement** Save automatically when the signed-in user leaves a room with unsent work. Opening that room from the sidebar or mobile drawer restores it in the ordinary composer.

**Appearance** In the existing room row’s second line, replace the last-message preview with a small wallpaper-accent “Draft” followed by an ellipsized text preview. Keep the room name and unread count in their usual positions. Restore the actual reply, file, poll and shared-item boxes using their current entrance and removal animations.

**Exact UI Text** Use “Draft” in the room list. “Reselect File” is reserved for recovery. For a file-only draft, use its original filename after that label. For other textless drafts, show the label alone.

**Behavior and Conditions** Store per account and room on this device. Preserve text, reply target, attached files and their order, stickers, polls, Calendar/Music shares and the last completed voice clip. Keep active recording and uploads in their existing lifecycle. Editing a sent message temporarily parks the unsent draft. Clear it after confirmed send, deliberate removal of all contents, leaving membership, or sign-out. If local storage cannot retain a file, identify that file on return with “Reselect File”. Never silently publish or drop it.

### Message Reactions · p. 19

**Placement** Under “Reply” in the existing message actions menu add “React”. Right-click on desktop or use the message’s existing actions button on touch. Offer it on a delivered member message while the user can participate in its room.

**Appearance** Selecting “React” replaces the menu with a small anchored popup using the existing emoji picker’s button squares, wallpaper palette and open/close motion. Present four choices in one row. Draw active reactions inside the original bubble below its content, as compact emoji-and-count buttons with the existing selected poll-option accent for the viewer’s own choices.

**Exact UI Text** Use “React”. Give the four emoji buttons the accessible names and icon tooltips “Thumbs Up”, “Heart”, “Laugh”, and “Check Mark”. Each count button announces its emoji, count and pressed state.

**Behavior and Conditions** Selecting an emoji toggles that member’s reaction and dismisses the picker. Tapping an existing count toggles it directly. At zero, remove the chip and reclaim its space. Dismiss an uncommitted picker by outside tap, Escape or Android Back. Keep reactions attached through text edits and clear them when the message disappears.

### Saved Messages · p. 20

**Placement** Add “Save for Me” just after “Pin” in a delivered message’s actions menu. Open the collection from the existing pin icon in any joined room, on desktop or touch.

**Appearance** Use the existing Pinned Messages popup. Replace its plain heading with two tab buttons, “Pinned” and “Saved”, and retain its single header X. Open on Pinned by default. The Saved tab uses the same preview row, Jump button and scroll layout, with the original room name above each saved preview.

**Exact UI Text** The toolbar icon’s accessible name and tooltip become “Pinned and Saved Messages”. The message menu switches between “Save for Me” and “Remove from Saved”. Use “No Saved Messages” only for an empty Saved tab.

**Behavior and Conditions** Pinned shows the current room. Saved shows the account’s saved references from all its joined rooms, newest save first. Jump rechecks access and opens the original message. If the original disappears, discard the stale reference. Removing a private save leaves any room pin in place.

### Show Conversation from Recent Links · p. 21

**Placement** In Home’s Recent Links card, place a conversation icon immediately before the existing copy icon on each row with a valid source room and message key. Keep the domain and path as the existing link to the website.

**Appearance** Use the existing copy button’s size, wallpaper-aware outline icon, hover, focus and touch target. Keep both actions at the right of the row when compact Home switches to tabs. Let the URL truncate before it pushes out either action.

**Exact UI Text** Set the new button’s accessible name and tooltip to “Show Conversation”. Use “Copy Link” on the neighboring copy button. Keep the URL, filename case and original room name as stored.

**Behavior and Conditions** Click or tap to open the originating room, load that exact message and trigger the existing search-result jump highlight. Use the source already tracked for the displayed URL, including the most recent occurrence when Home deduplicates a URL. If the source disappears before the tap completes, keep Home’s search and scroll position and use the existing toast style with “Message Unavailable”.

### Trim a Voice Clip · p. 22

**Placement** Inside the existing Voice Message popup, put “Trim” on the finished clip’s preview row directly after its duration. Show it once a playable duration is known and preparation and recording have finished.

**Appearance** Expand two labeled range handles inside the existing preview card. Match its seek rail, accent fill and timestamps. Keep the same popup header X. On a narrow phone, put both endpoints beneath the rail and allow keyboard arrow steps as well as touch dragging.

**Exact UI Text** Use “Trim”, “Start”, “End”, and “Reset Trim”. Show Reset Trim only after a boundary moves. Keep “Attach Clip” as the sole action that puts the clip in the composer. Remove the standing ready-to-record and ready-to-attach instructions. Use “Preparing Audio…” only while preparation is underway.

**Behavior and Conditions** Play previews only the selected interval. Start must precede End. Reset Trim restores the full interval. Collapsing the trim controls preserves the selection. Add Recording appends after the retained interval, and Attach Clip writes the selected audio into the ordinary voice file card. Discard clears the unsent clip.

### Reply to One Attachment · p. 24

**Placement** For a delivered message with multiple attachments, use the existing “Reply” action on the specific item targeted by a desktop right-click or touch long press. The bubble’s own menu and the row-level touch actions continue to reply to the whole message.

**Appearance** Reuse the existing reply box, avatar, remove X, animation and composer position. Show the chosen filename in its preview line with the existing attachment glyph. Render the same filename in the sent reply preview. Keep any already staged files in their own file box.

**Exact UI Text** Keep “Reply” and the reply box’s accessible dismissal name “Cancel Reply”. Preserve the filename’s capitalization. Use “Attachment Unavailable” when a referenced attachment has been removed.

**Behavior and Conditions** Associate the reply with both the message and the specific attachment. Maintain that association when editing or reordering neighboring files, including multiple files with the same name. Selecting the sent preview jumps to the parent and briefly highlights the chosen item using the existing jump cue.

### Back to My Place · p. 25

**Placement** Only after a successful jump within the same open room, place one “Back to My Place” button at the bottom center of the message viewport, immediately above the composer overlays. Offer it when the jump actually changed the visible message range.

**Appearance** Borrow the compact Jump button from search results, with its normal border, focus ring and wallpaper colors. Give the button its own narrow layout row so it never covers a reply or upload card. The desktop and phone layout use the same labeled button.

**Exact UI Text** Use “Back to My Place” as the visible and accessible name. The labeled button needs no tooltip or separate dismissal control.

**Behavior and Conditions** Remember the first visible message and its offset before the initial jump. A chain of jumps retains that original location. Pressing the button restores it, then removes the button. Arriving back there by scrolling also removes it. Clear the location on room or account change. If the anchor is deleted, restore the nearest surviving neighbor.

### Point at a Shared Screen · p. 26

**Placement** In the presenter's screen-tile menu, put Allow Pointers after Pause/Resume and after Hide Screen if that feature is present. Open that menu by right-clicking the tile or holding it on touch. Once enabled, show one pointer icon beside the viewer eye on each friend's focused view of that screen.

**Appearance** Use the tile's existing icon size and pressed treatment. Clicking the icon arms one tap on the video. Draw a small accent ring at the tap with the viewer's existing display name beside it. Fade both after two seconds. Show the indicator inside the shared image, including on phones. Keep the transport bar clear.

**Exact UI Text** Label the presenter switch “Allow Pointers”. Give the viewer icon the tooltip and accessible name “Point at Screen”, changing to “Cancel Pointer” while armed. Leave the rest of the video clear.

**Behavior and Conditions** Start off for each share. A single tap places a point. Drag and pinch still pan and zoom. Map the point to the video frame, ignoring its margins. Clear pointers on pause, source change, unfocus or disconnect. This feature draws inside app views. The Windows presenter's middle-button drawing still requires Call Overlay. Pause or Hide Screen disarms pointing. Relaunching the share starts with consent off.

### Test My Microphone Before Joining · p. 27

**Placement** Only in the existing room-call preview, put a small chevron immediately right of Join Call, matching the Mute and Input Settings split control. Join Call keeps its normal one-tap action. The chevron opens a compact popup anchored to it. Hide the chevron while joining or transferring, and whenever Move Call Here replaces Join Call.

**Appearance** Reuse the Input Settings selector and the capture popup's header, fade, viewport clamp and single X. Under the selector place one primary action. After a sample exists, put the smaller Record Again action beside it, stacked on narrow phones. During recording, use a read-only level bar styled with the Input Volume track and accent fill.

**Exact UI Text** Use “Test Microphone” for the chevron tooltip and heading, and “Input Device” for the field. The action cycles through “Record Sample”, “Recording…”, “Play Sample” and “Stop Playback”. Show “Record Again” once a sample exists. Name the X “Close Microphone Test”.

**Behavior and Conditions** Request mic access on Record Sample. Record three seconds locally, then enable playback. Changing the device discards the sample and selects that input for Join. On denial, show “Microphone Access Denied” in the existing device status slot. Joining, leaving the preview, X, outside tap, Escape or Android Back releases all test audio.

### Move a Voice Call to Another Device · p. 28

**Placement** On the receiving device, open the same room. If the account is already connected elsewhere, use the Join Call position in the existing call preview for the move action. Route the sidebar call entry to this preview instead of starting a second join.

**Appearance** Use the Join button's dimensions and accent, with a phone-and-arrow icon. Reuse its busy indicator during transfer. On touch, put the action in the same preview footer. Add no transfer modal or permanent device list.

**Exact UI Text** Use “Move Call Here” as the button’s visible label and accessible name, changing to “Moving Call…” while busy. On failure show one “Could Not Move Call” toast and restore the move action.

**Behavior and Conditions** Enable only for a live session of this account in this room, on a different device. For this voice-only move, disable it during outgoing camera or screen sharing and show “Stop Sharing on the Other Device” on the disabled control. Prepare the receiving audio silently and verify the connection before switching devices. Preserve mute and deafen. Keep the old session if preparation fails.

### Hide the Last Shared Frame · p. 29

**Placement** Add Hide Screen directly below the existing Pause/Resume row in the presenter’s screen-tile menu. Place Allow Pointers after Hide Screen when both features are present. The menu is opened by right-click or long press. Show it only for the presenter's own active screen share, including when an ordinary frozen frame is already displayed.

**Appearance** Use a normal menu row and crossed-screen icon. Fill the entire shared image with the call tile's opaque background and use the existing centered pause-label position. Cover thumbnails and full-screen views too.

**Exact UI Text** Label the new action “Hide Screen” and the concealed tile “Screen Hidden”. In the menu, use the existing “Resume” row as the sole way to resume. The Hide Screen row disappears while hidden.

**Behavior and Conditions** Send a neutral frame and clear the old paused preview immediately. Keep shared audio paused while allowing ordinary call speech. Hide viewer pointers and presenter ink. Joining viewers get the blank frame. Changing capture sources while hidden must keep the replacement hidden until Resume. Stopping the share removes the tile normally.

### Up Next · p. 30

**Placement** In Music, insert “Play Next” immediately after “Play” in a playable track’s existing three-dot menu. Show it only while this player has a current track and controls playback. On desktop and phone, use the track menu that already exists.

**Appearance** In the full Music screen’s bottom player, place one list icon just after Repeat while queued items or pending Jam requests exist. It opens an anchored popup with the Poll Votes header, a single X, and rows using Music artwork, title and artist. Each row has a single remove icon. Omit a sidebar or tray copy of the queue button.

**Exact UI Text** Menu action “Play Next”. Icon tooltip and popup heading “Up Next”. Remove icon “Remove from Queue”. X accessible name “Close Up Next”. A queued item uses its stored title and artist verbatim.

**Behavior and Conditions** Insert the selection at the front. Selecting the same recording again moves its existing entry to the front. On Next or track end, play the first available queued song, then return to the original playlist position with its shuffle order intact. On a standalone library track, Next is available while items remain, then playback ends. Explicit queue entries take precedence over repeat-one. A Jam guest follows the host. A confirmed Stop, sign-out, or manually starting a different playlist clears this temporary queue. Stopping that only opens End Jam must leave the queue intact until confirmation.

### Song Requests in a Jam · p. 31

**Placement** For an active Jam guest, put “Request Song” in the track-menu position used for “Play Next”. A host sees pending requests under their queue in the full Music screen’s existing Up Next popup. Pending requests alone make the queue icon available.

**Appearance** Use Music’s standard artwork and title row, with the requesting friend’s name beneath the track title. Add one check and one X inside the row. Space and label them like existing icon buttons. On narrow screens keep both in the row and truncate the title. The header X closes the popup; the row X dismisses only that request.

**Exact UI Text** Use “Request Song”, “Requested”, “Requests”, “Add to Queue” and “Dismiss Request”. The last two are icon names and tooltips. Use the stored requester and track names. Hide the Requests heading with the last request.

**Behavior and Conditions** Permit one pending request per guest and recording. Pending changes its menu action to disabled “Requested”. Accept appends to the end of the host’s queue and removes the request in one operation. Dismiss has no playback effect. Remove pending requests when the Jam ends or the guest leaves. Leave the guest’s volume personal. On host acceptance, key the operation to the Jam, requester and original recording so a retry cannot queue it again.

### Lower Music During Conversation · p. 32

**Placement** In the existing call Output Settings popup, put one switch directly after Output Volume. Offer it only while joined to a call on a client with the shared Music player. Use the switch style already used in Settings. It can be set before a track starts.

**Appearance** Keep it on the same line as its text, with the label on the left and the switch on the right. Reuse the existing popup width, padding, keyboard behavior and close handling on all three clients. Leave the Music transport and the call panel free of extra indicators.

**Exact UI Text** The single visible label and accessible name are “Lower Music During Speech”. Expose the switch’s checked state. The switch starts off and needs no helper text or hover tooltip.

**Behavior and Conditions** When enabled and a remote, locally audible participant speaks, fade this listener’s Chat App Music to 35% of their selected volume over 150 ms. After 700 ms of silence, restore it over 300 ms. Ignore the local mic, shared-screen sound and muted participants. Leaving the call or switching it off restores the latest slider value. The slider, Jam clock, Spotify and other listeners’ audio levels keep their own state.

### Resume a Merge Party Run · p. 33

**Placement** Use Merge Party’s existing Pause action as the save trigger. On a fresh opening of the same room’s game, replace the primary Play label with “Resume Run” only if this account has a valid locally saved board. Show one secondary “New Run” beside it. A still-live paused game keeps its existing Resume path.

**Appearance** Use the game’s own start-screen buttons, focus ring and touch sizing. Keep the normal start screen, theme and count of overlays. Stack the two buttons at limited widths. This deliberate press restores the board and resumes it in one step.

**Exact UI Text** Use “Resume Run” and “New Run”. Keep “Resume” on the existing pause screen and “Continue” in the separate checkout confirmation. If a checkpoint cannot be written when pausing, show “Could Not Save Run” once inside the pause panel. Print no save-success banner.

**Behavior and Conditions** Save score, pieces, positions, movement, held/next pieces, abilities and timing at a consistent paused simulation step. Scope it to this account, device and room. New Run discards the old checkpoint only once the fresh run starts. Clear it after a completed run. A corrupt or incompatible checkpoint must still let Play start normally. Saving a checkpoint never records a final score.

### Bopl Touch Control Layout · p. 34

**Placement** Add one “Swap Touch Controls” switch inside Bopl Royale’s existing Settings grid, immediately below the ability bindings. Show it under the same coarse-pointer condition as the game’s on-screen controls, including a touchscreen browser. Save this preference with the game’s local settings on this device.

**Appearance** Copy the Screen Shake checkbox and its spacing. Switching it on exchanges the movement group and ability group, keeping left and right movement in their familiar internal order. Keep the jump button beneath movement and each ability’s label and slot. Apply safe-area insets at both edges.

**Exact UI Text** The only new label is “Swap Touch Controls”. The associated checkbox announces checked or unchecked. Keep existing ability names and bindings. Use the current Settings exit action.

**Behavior and Conditions** Start with the current layout. Apply a change on the next frame after releasing any active virtual button, so a finger held during the transition cannot leave an ability stuck. A rotation reflows the selected layout. Preserve keyboard, mouse, game physics, and other players’ controls.

### Compare Our Schedules · p. 35

**Placement** When looking at another person’s schedule, add “Compare With Mine” beside Copy Schedule in that schedule’s header. Show it only when the signed-in account has an assigned schedule and both sets of rows are available. Keep it out of the bell schedule and your own schedule.

**Appearance** Use the existing small schedule button. In the current table area, show time and the two account display names as column headers. Use existing row borders and the selected-day style. On phones stack both names and class values inside each time row. Keep the day switcher in place.

**Exact UI Text** Use “Compare With Mine” in normal view and “Show Schedule” in the same button position while comparing. Mark overlapping free time with “Both Free”. Display actual names, classes, times and room numbers as stored. No legend or second back button.

**Behavior and Conditions** Compare real time intervals for the chosen day and bell schedule. Only mark a block as free when both records explicitly identify free time or lunch; an empty record means unknown. Adjacent classes can be split at different bell times. Changing the chosen person exits comparison. Changing weekday recalculates it without losing the selected friend.

### Start a Timer by Duration · p. 36

**Placement** Extend Set Timer inside Time Display. In the proposed Set Timer popup, add a two-option selector above its inputs. If the popup conversion is built separately, reuse this same form there. Keep the parent’s Set Timer as the only launch control.

**Appearance** Use the existing compact choice-button treatment. “Clock Time” shows the current time fields and AM/PM. “Duration” swaps that region for a numeric minutes input and three small duration choices in a wrapping row. A preset fills the input. A single primary Start button confirms either mode.

**Exact UI Text** Use “Clock Time”, “Duration”, “Minutes”, “5 Min”, “15 Min”, “25 Min”, “Until the Bell” and “Start”. Keep “Eastern Time” only in Clock Time. Give icon-only dismissal the name “Close Set Timer”.

**Behavior and Conditions** Show Until the Bell only when today’s effective schedule has an active period with a future end time. Selecting it shows that end time and binds the target to the bell rather than rounding it to whole minutes. Manual duration accepts 1–1,440 whole minutes. Start replaces the current timer only after validation. Dismissal keeps the old timer and the Time Display view.

### Make a Calendar Note from a Poll · p. 37

**Placement** In the original room poll’s footer, show one “Add to Calendar” action for its author only after the poll has ended, has at least one vote and has a single winning option. Keep it out of Home previews, tied polls and deleted-message placeholders.

**Appearance** Match the existing poll action buttons. Selecting it opens the existing compact calendar date picker beside the button. Choosing a supported date opens that day’s existing Add Notes editor. Prefill it with the winning option as editable user text, with the usual Calendar attendance and reminder controls.

**Exact UI Text** Use “Add to Calendar” on the room button and “Choose Date” on the picker. Preserve the calendar’s existing “Add Note” commit button. When the source room is private, mark this draft “Shared With Everyone” once beside Add Note so posting outside the room is clear.

**Behavior and Conditions** Picking a date creates a draft only. The calendar save is the single publication action. If the chosen date already has an unsaved draft, retain it and let the author finish it first; show “Finish the Current Note”. Save once per source poll and replace its action with “View Note” after success. Failed saves keep the draft available. Preserve the ordinary room composer while visiting Calendar.

### Recover a Replaced Notepad Draft · p. 38

**Placement** Inside the existing Notepad modal, put one “Restore Previous Note” text button in its bottom status bar after a nonempty draft is replaced by New or a successful Open. Use the existing small file-action button style. A canceled file picker never exposes this action.

**Appearance** Keep the filename, search bar, counts and editor layout in place. On a narrow screen let the status bar wrap at the button. Make the action available only while its replacement is still unedited, so a restore cannot overwrite newly typed work. It uses no additional popup.

**Exact UI Text** The only added label is “Restore Previous Note”. It is also the accessible name. Omit the old “New note ready”. message when restoration is available. Keep actual filenames exactly as entered.

**Behavior and Conditions** Save one previous nonempty draft in this account’s current tab, including its filename, text and selection. Restore it in one click and return keyboard focus to the editor. Clear the recovery action after restore, the first new edit, sign-out or tab closure. Preserve the previous draft if an import fails.

### Mute from a Game · p. 39

**Placement** With a Windows host that supports global shortcuts, add one field immediately below Background Running in Settings → Preferences → Behavior. A user can set the shortcut before joining a call. Show the field only on a supported host.

**Appearance** Reuse the existing Blackout Cloak key field and small Edit control. Clicking Edit turns the field into a key recorder in place. Escape abandons the edit. While recording, accept Backspace to clear an assigned shortcut. Expose one Clear button for touch or mouse users only in edit mode. Render conflict feedback immediately below this field.

**Exact UI Text** Label the field “Global Mute Shortcut” with “Unassigned” or its key combination as its value. Use “Edit” and “Clear”. While recording show “Press Shortcut”. For a registration conflict show “Shortcut Already in Use”.

**Behavior and Conditions** Default to unassigned. Briefly test the binding on edit and save it on this PC if available. Claim it during a joined call and release it on leave or quit. Each press calls the same mute action as the tray. Ignore key repeats. Respect deafen and keep the previous binding on failure. Reuse the shared Mute action for foreground input and existing in-app controls.

### Share Only the Game’s Audio · p. 40

**Placement** On a host that can capture a single app's playback, replace the Share System Audio checkbox in the existing Share Screen and Change Shared Source popup with one Audio selector, in the same position above the source thumbnails.

**Appearance** Use the same compact selector as Output Device, with no subtitle. Keep the capture thumbnails, their selection gesture, popup animation and one header X. In the shared chooser, selecting a tile commits. In the native fallback, selecting a tile enables its existing Share button.

**Exact UI Text** Label the field “Audio” and offer “Off”, “System Audio” and “Selected App Only”. If the selected source becomes unavailable, show “App Audio Unavailable” in the popup's existing status slot. Use the same selector in a capable packaged fallback picker. When it offers only the existing checkbox, label it “Share System Audio”. Remove the generic source-selection instruction. Retain any browser-owned consent step.

**Behavior and Conditions** Carry forward the existing audio choice on a source change. In Selected App Only mode, enable eligible application-window tiles and dim whole-screen sources. Bind audio to that window's process. If capture fails, keep any current share and reopen the chooser. Never substitute system-wide sound. Preserve mic and call-audio exclusions. On unsupported hosts use the existing picker, including browser tab audio where offered.

### Rings and Mentions When Closed · p. 41

**Placement** Under Push Notifications in Settings → Preferences → Behavior, add one indented switch on phones that support registered background delivery. Show it only when Push Notifications is on and Android notification permission is granted.

**Appearance** Reuse the adjacent switch, label and spacing. When enabled, post through the existing message and ring notification channels. For rings, display the caller's name and room once. Remove the current instruction repeating the Answer action.

**Exact UI Text** Label the switch “Alerts When Closed”. Use “Answer” and “Decline” for ring actions. A tap on the notification body opens the room preview. For a mention, the body opens the original message.

**Behavior and Conditions** Default off. On opt-in, register this device with the shared backend. Deduplicate foreground and background delivery by event ID. Respect Do Not Disturb, membership and expiry. Cancel a ring answered elsewhere. Revoke delivery on sign-out or opt-out. Use the same rules for Web Push on eligible hosted browsers. Delivery depends on OS permission and service availability. Offer delivery for ordinary closed-app use. Android can suppress delivery when the user force-stops the app. A later sign-in must never receive the prior account’s alerts.

### Share to a Room from Android · p. 42

**Placement** Choose Chat App in Android's system Share sheet. After sign-in, present one compact room picker above the current app view. Use the capture popup's heading, fade and single X, with a scrollable list of joined rooms in the sidebar's existing order.

**Appearance** Use each room's actual icon and name, one row per destination. A tap selects it and dismisses the popup. Stage photos in the usual file boxes with their existing animation. Insert shared link text at the end of the composer on a new line.

**Exact UI Text** Title the picker “Share to Room” and name its X “Close Room Picker”. Keep the ordinary composer button and its “Send Message” tooltip. For an empty list show “No Joined Rooms”.

**Behavior and Conditions** Show the picker only for an incoming system share. Keep existing draft text, files, reply and poll. Wait for active recording or editing to finish before switching rooms. Apply normal attachment limits. One share intent can stage only once, including after rotation. Cancel or sign-out clears the pending import. The room picker and staging can also serve an installed web app with share-target support. When room switching would discard unsent work, first preserve the current draft or keep the import pending. If capacity is exceeded, show the existing limit feedback once and keep the current draft.

---

# Authentication exception — shared web 2026.11.16-1

The start, sign-in, create-account and auth-only notice use `css/auth-refresh.css` and `js/accounts/sign-in-ui.js`. They intentionally have white square surfaces, Segoe UI, underlined inputs and no app tooltips. Never reuse the auth notice or styling inside the signed-in app. `auth-controls` must be declared before `ui-controls` so its narrowly scoped important declarations win. All signed-in control/typing rules below remain in force.

---

# Shared UI controls

This contract applies to the shared app shell, authentication screens, dialogs,
menus, calendar, settings, editor and activity window controls. Embedded game
canvases, imported HTML and user-written content retain their own presentation.

## Buttons and typography

`css/ui-controls.css` is the final shared control layer. Keep its link after the
feature styles and before `css/scrollbars.css` in `index.html`. The named layer
owns important button appearance rules so older feature-specific overrides do
not create another button design. Adjust its tokens to change the design.

Use the existing `.btn` for text actions and `.icon-btn` for icon actions.
Use `.primary` for primary actions and `.danger` for destructive actions. Reuse
the shared border, 10px corner radius, font family, weight, focus outline and
hover treatment. Keep compact and touch dimensions in the owning feature.
Selected tabs, muted microphones, active sharing, saved stars and destructive
actions must stay visually distinct. Add any new state to the shared layer and
verify the actual computed style both before and after toggling it.

Avoid component-specific glow, gradients, font families, text transforms or
hover motion. UI controls use `--font-ui`; code editors, font previews and
user-selected content fonts can retain their intentional typeface. Do not style
content cards, avatars, swatches or switches as ordinary action buttons.

## Labels and tooltips

Write application-owned short labels in natural English Title Case: `Room
List`, `Create or Join Room`, `Find in Note`, `The Santino of City`. Preserve
acronyms and product names. Sentence descriptions stay sentence case. Never
capitalize stored user names, filenames, messages, room names or calendar notes.

`js/ui/tooltips.js` registers immediately after `ui/sidebar`. It reuses the
existing `#sidebar-tooltip` portal and automatically reconciles inserted and
updated controls. Always give icon-only actions a meaningful, state-aware
`aria-label` (for example, `Show Password` becomes `Hide Password`).
Self-explanatory text buttons have no redundant tooltip. Hidden text and
single-letter tool glyphs do not count as explanatory visible labels.

- Prefer `aria-label` for icon actions. Existing `data-tooltip` is supported.
- Avoid native `title` popups; the shared controller converts legacy titles.
- Use `data-tooltip-descriptive` only when the visible value needs a separate
  action or explanation, such as resetting a zoom percentage.
- Use `data-tooltip-preserve-case` for labels containing user-written content.
- Use `data-ui-tooltip="off"` for a surface with its own rich tooltip controller.
  Member status, classmates and timestamps retain their interactive/content
  behavior while sharing the tooltip appearance.
- Call `ChatApp.refreshTooltips(container)` if a feature hides text by changing
  only CSS classes and needs reconciliation before its next hover/focus.

Keyboard focus, Escape, scrolling, disabled hover, viewport bounds and touch
dismissal are supported. Do not add another tooltip event system for a new
ordinary button. Keep unrelated `aria-describedby` associations intact.

## Verification and release

Run `npm run test:ui-consistency`, `npm run test:browser`, and `npm test` after
shared-control changes. Also run the affected feature's browser tests; menus,
calendar, media/editor and composer have their own layout/state checks. Use
isolated fixtures; do not mutate production account data for a visual review.

Update the shared web version, asset revision and web/mobile revision together.
This design release requires no native build, native version bump or manifest
change. Keep the existing combined update control and shared update systems.
Read `NATIVE-UPDATES.md` before any future updater work.

Run `npm run audit:upload` before packaging. Keep every supplied source path,
with at most 100 files recursively in each top-level upload folder and in the
loose-root selection. Exclude dependencies, build output, captures and private
signing material. New tests belong in `tests-release` while `tests` is near its
upload limit.

## Shared web -5 refinements

Close/dismiss/X controls retain accessible names but have no tooltip. Message file and sticker surfaces have no tooltip; nested download and playback controls remain eligible. Keep these exclusions in tooltips.js so dynamically inserted messages follow the same policy. Editor zoom uses the descriptive tooltip `Scroll to Zoom · Click to Reset`.

Room toolbar, composer tools and the admin/settings dock use transparent resting surfaces with shared hover feedback. Send remains a filled primary action. Room plus and list toggle use the same neutral treatment. Preserve green active/join call states. The sidebar rail uses centered 44px targets with 22px block SVGs; avoid padding that pushes icons outside the available box. Run `npm run test:ui-refinements` after changing these rules.

## Shared web 2026.11.10-1

The reader receipt is deliberately sentence case: `Seen by`. Keep that exact label. Spotify seek and control states use the shared blue/control tokens. GradeSort auth layouts live in `css/auth-refresh.css`, before the shared controls; preserve their original element IDs and GradeSort branding on narrow screens. Upload layouts live in `css/upload-progress.css`; pending cards are noninteractive, with filename centered in the header and the progress meter at its right. See `UPLOAD-AUTH-TABS.md` for lifecycle and preview rules.

## Tooltip motion and sliders

All tooltips should have the same hover and unhover animation. Use the shared motion tokens, keep each tooltip mounted for its exit transition, and respect reduced motion. Ordinary range inputs inherit the sidebar Music seek style. Refresh the fill after setting a value in code with `App.syncPreciseRangeVisual(input)`. Keep the image editor hue spectrum so users can pick a color.

## Call and Music hover targets

Keep participant and share surfaces free of tooltips. Attach viewer details to the eye and preserve accessible names on tile controls. In the class tooltip, set the name-to-divider padding and divider-to-viewers gap together. Keep the Music screen’s editable fields and deliberate reorder gestures usable when changing selection styles.

## Wallpaper colors

Use the shared surface, text, border, and control properties for new signed-in
features. The active wallpaper palette in `css/wallpaper-palette.css` supplies
their colors. A component with its own gradient or legacy color can consume
a wallpaper role with its existing color as the fallback, for example
`background: var(--wall-raised, #222c38)`. Use `--wall-accent-ink` for text or
icons on a solid wallpaper accent. The navigation rails and Home cards use
`--wall-glass` for the user's panel opacity setting. Menus and overlapping
dialogs use solid panels to keep labels readable.

Keep media pixels, editor paint and swatches, presence states, warnings and
destructive actions recognizable. Run `node tests-release/wallpaper-theme.browser.cjs`
when changing a feature's colors. The test checks painted properties after
sampling warm and cool images in desktop and phone layouts.
