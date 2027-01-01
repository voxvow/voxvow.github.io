// Real accounts are OFF until this file is filled with YOUR identity provider details.
// No config => no Login/Register UI anywhere (never fake auth).
// Microsoft Entra External ID: create a customer tenant, register an app with redirect URI
// platform type "Single-page application" (this enables CORS on the token endpoint),
// create a sign-up/sign-in user flow, then paste the values below and set enabled:true.
// Authority format: https://<tenant-subdomain>.ciamlogin.com/<tenant-id-or-domain>
export const authConfig = {
  enabled: false,
  authority: '',                 // e.g. https://voxvow.ciamlogin.com/voxvow.onmicrosoft.com
  clientId: '',                  // Application (client) ID
  redirectUri: '',               // e.g. https://voxvow.github.io/account/
  scope: 'openid profile email',
};
export default authConfig;
