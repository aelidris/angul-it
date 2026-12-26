# Angul-It

Run `npm ci` and `npm start`, then open http://localhost:4200. The development command starts Angular and its verification API. Angular proxies same-origin API requests to the Node process on port 4300.

For deployment, run `npm run build` followed by `npm run serve`. The Node process serves the Angular build and the API together. It binds to `127.0.0.1:4200` by default. Set `HOST` and `PORT` to match your deployment and expose the app through HTTPS. The production session cookie uses `Secure` by default. For a local HTTP preview, run `CAPTCHA_SECURE_COOKIE=0 npm run serve`.

The server creates each challenge set, checks submissions and stores verified progress for up to two hours. Restarting verification invalidates the previous session. Sessions live in one Node process and reset when that process restarts. Existing browser-stored verification progress is discarded on upgrade. Browser storage only holds unfinished input drafts for the active run.

Run `npm test -- --watch=false` for the Angular tests and `npm run test:server` for the verification API regression test.
