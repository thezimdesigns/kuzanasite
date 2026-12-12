/**
 * The KUZANA SCEEZ email footer: partner logos, tagline and contact links.
 * Table-based with inline styles so it holds up in Gmail and Outlook. The
 * logos are served from /email/ on the live site and must stay absolute URLs.
 * Used on every automatic email unless staff design their own (admin → Email).
 */
export const BRAND_FOOTER_HTML = `<!-- KUZANA SCEEZ AUTO-EMAIL FOOTER START -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:600px;">
 <tr><td style="padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>
   <td style="height:3px;width:34%;background:#0E7A3F;font-size:0;line-height:0;">&nbsp;</td>
   <td style="height:3px;width:33%;background:#F2B705;font-size:0;line-height:0;">&nbsp;</td>
   <td style="height:3px;width:33%;background:#2A3F8A;font-size:0;line-height:0;">&nbsp;</td>
  </tr></table>
 </td></tr>
 <tr><td align="center" style="padding:22px 0 18px 0;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>
   <td align="center" style="vertical-align:middle;padding:0 9px;"><img src="https://www.kuzana.org.zw/email/expo.png" alt="KUZANA SCEEZ - Sport Creative Economy Expo of Zimbabwe" width="106" height="44" style="display:block;border:0;width:106px;height:44px;margin:0 auto;"></td><td style="width:1px;background:#E2E2E2;font-size:0;line-height:0;">&nbsp;</td><td align="center" style="vertical-align:middle;padding:0 9px;"><img src="https://www.kuzana.org.zw/email/mosrac.png" alt="Ministry of Sport, Recreation, Arts and Culture" width="52" height="52" style="display:block;border:0;width:52px;height:52px;margin:0 auto;"></td><td style="width:1px;background:#E2E2E2;font-size:0;line-height:0;">&nbsp;</td><td align="center" style="vertical-align:middle;padding:0 9px;"><img src="https://www.kuzana.org.zw/email/nhimbe.png" alt="nhimbe trust" width="123" height="36" style="display:block;border:0;width:123px;height:36px;margin:0 auto;"></td><td style="width:1px;background:#E2E2E2;font-size:0;line-height:0;">&nbsp;</td><td align="center" style="vertical-align:middle;padding:0 9px;"><img src="https://www.kuzana.org.zw/email/zitf.png" alt="Zimbabwe International Trade Fair" width="76" height="28" style="display:block;border:0;width:76px;height:28px;margin:0 auto;"></td><td style="width:1px;background:#E2E2E2;font-size:0;line-height:0;">&nbsp;</td><td align="center" style="vertical-align:middle;padding:0 9px;"><img src="https://www.kuzana.org.zw/email/ecosystems.png" alt="KUZANA SCEEZ Ecosystems (Pvt) Ltd" width="139" height="38" style="display:block;border:0;width:139px;height:38px;margin:0 auto;"></td>
  </tr></table>
 </td></tr>
 <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#222222;padding:0 20px;">
  <b style="color:#2A3F8A;">KUZANA SCEEZ</b><span style="color:#C8C8C8;">&nbsp;&middot;&nbsp;</span>Sport &amp; Creative Economy Expo of Zimbabwe. <b style="color:#B8860B;">#FromTalentToGDP</b>
 </td></tr>
 <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;color:#555555;padding:6px 20px 0 20px;">
  Bulawayo, Zimbabwe<span style="color:#C8C8C8;">&nbsp;&middot;&nbsp;</span><a href="mailto:technical-partner@kuzana.org.zw" style="color:#555555;text-decoration:none;">technical-partner@kuzana.org.zw</a>
 </td></tr>
 <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:19px;padding:4px 20px 0 20px;">
  <a href="https://www.kuzana.org.zw" style="color:#0E7A3F;font-weight:bold;text-decoration:none;">www.kuzana.org.zw</a><span style="color:#C8C8C8;">&nbsp;&middot;&nbsp;</span><a href="https://www.facebook.com/profile.php?id=61589401838099" style="color:#2A3F8A;font-weight:bold;text-decoration:none;">Facebook</a>
 </td></tr>
</table>
</td></tr></table>
<!-- KUZANA SCEEZ AUTO-EMAIL FOOTER END -->`;

/** Plain-text version, for the text part of each email. */
export const BRAND_FOOTER_TEXT = `KUZANA SCEEZ · Sport & Creative Economy Expo of Zimbabwe. #FromTalentToGDP
Bulawayo, Zimbabwe · technical-partner@kuzana.org.zw
www.kuzana.org.zw · Facebook: https://www.facebook.com/profile.php?id=61589401838099`;

/** A footer laid out as its own full-width table sits below the message, not inside its column. */
export function isFullWidthFooter(html: string) {
  return /^\s*(<!--[\s\S]*?-->\s*)?<table/i.test(html);
}
