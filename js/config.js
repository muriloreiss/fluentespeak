// Conta na nuvem (Firebase, plano gratuito). Com os dois campos vazios o app funciona sem login.
// A apiKey do Firebase para web é pública (identifica o projeto); a segurança vem das regras em tools/firestore.rules.
export const FIREBASE = { apiKey: 'AIzaSyBSNwr1ppm9RpPaMfgto0MtulGNXDn7l_0', projectId: 'fluente-2027', appId: '1:500117563919:web:f1d1059fdd711a501e517a', databaseURL: 'https://fluente-2027-default-rtdb.firebaseio.com' };
// App Check (proteção da IA contra uso fora do app): chave de site do reCAPTCHA registrada no Firebase.
// provider: 'v3' (reCAPTCHA v3) ou 'enterprise'. Vazio = a IA é chamada sem o App Check.
export const APP_CHECK = { provider: 'enterprise', siteKey: '6LdTZkUuAAAAAPpIWU8hsTLj7cYrNVwlFUAnyTxJ' };
