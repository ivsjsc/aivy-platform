import { createHash, randomBytes } from 'node:crypto';
import { env } from './config.js';

export const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function normalizeEmail(value:unknown):string {
  return typeof value==='string'?value.trim().toLowerCase():'';
}
export function validEmail(value:string){return value.length<=254&&emailPattern.test(value);}
export function validPassword(value:unknown): value is string {
  return typeof value==='string'&&value.length>=10&&value.length<=256&&/[A-Za-z]/.test(value)&&/[0-9]/.test(value);
}
export function newToken(){return randomBytes(32).toString('base64url');}
export function tokenHash(token:string){return createHash('sha256').update(token).digest('hex');}
export function validToken(token:unknown):token is string{return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token);}
export function emailConfigured(){return Boolean(env('AIVY_EMAIL_API_KEY')?.trim()&&env('AIVY_EMAIL_FROM')?.trim());}
export function recoveryLink(purpose:'password_reset'|'email_verification',token:string,email:string) {
  const url=new URL(env('AIVY_PUBLIC_ORIGIN')||'https://aivy-platform.pages.dev');
  if(url.protocol!=='https:' && env('NODE_ENV')==='production')throw new Error('HTTPS public origin required');
  url.pathname='/';url.search='';url.hash=purpose==='password_reset'?'reset='+encodeURIComponent(token):'verify='+encodeURIComponent(token)+'&email='+encodeURIComponent(email);
  return url.toString();
}
export async function sendAuthEmail(email:string,purpose:'password_reset'|'email_verification',token:string) {
  const key=env('AIVY_EMAIL_API_KEY');const from=env('AIVY_EMAIL_FROM');
  if(!key||!from)throw new Error('Email provider unavailable');
  const reset=purpose==='password_reset';
  const text=reset?'Đặt lại mật khẩu Aivy':'Xác minh email đăng ký Aivy';
  const url=recoveryLink(purpose,token,email);
  // The raw token is delivered only to the recipient and never logged or returned by the request API.
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},
    body:JSON.stringify({from,to:[email],subject:text,text:text+'\n\n'+url+'\n\nLiên kết dùng một lần và hết hạn sau 20 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.'}),
    signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw new Error('Email provider request failed');
}
