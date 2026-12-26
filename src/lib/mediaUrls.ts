export function validateMediaUrl(value:string): string | null {
 try {const url=new URL(value);if(url.protocol!=='https:' && !(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))return 'Use an HTTPS media URL.';
 if(/(^|\.)(youtube\.com|youtu\.be|facebook\.com|fb\.watch)$/i.test(url.hostname))return 'A YouTube or Facebook watch page is not a direct video stream.';
 if(!/\.(m3u8|mp4|webm|ogg|ogv|mov)$/i.test(url.pathname))return 'Use a direct .m3u8, .mp4, .webm, .ogg, .ogv, or .mov media URL.';
 return null;}catch{return 'Enter a valid media URL.';}
}
