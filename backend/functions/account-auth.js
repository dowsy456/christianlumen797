'use strict';
const crypto = require('node:crypto');
const safe = value => typeof value === 'string' && value.length > 0 && value.length <= 180 && !/[.#$\[\]/\x00-\x1f\x7f]/.test(value);
async function authenticate(code,password,value) {
  if(!safe(code) || typeof password!=='string' || !password || password.length>512)return false;
  const digest=crypto.createHash('sha256').update(password).digest('hex');
  const [account,current]=await Promise.all([value('credentials/'+digest),value('users/'+code+'/credentialHash')]);
  return account===code && current===digest;
}
module.exports = { authenticate, safe };
