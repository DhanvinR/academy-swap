# [AcademySwap](https://dhanvinr.github.io/academy-swap/)

A placement exchange for Sligo, Mayo, Ballinasloe and Letterkenny. The static client is built for GitHub Pages under a repository subpath. The PostgreSQL database stores placements, bookmarks, requests and messages outside the repository. No third-party student accounts are required.

## Try it locally

Use Node.js 22.13 or newer. Run the following in this folder.

```sh
npm ci
npm test
npm run build
npm start
```

Open [the local app](http://127.0.0.1:4189/academy-swap/) in two different browser profiles to test swaps. The server binds to loopback and uses a separate PostgreSQL database under .data. Set EPHEMERAL_DATABASE=1 before starting for in-memory testing. The local database is never included in the website or uploaded.

## Deploy the live board

1. Use a new Supabase project. Run database/setup.sql in its SQL editor. This creates a private schema with restricted table access and two callable functions in the public schema for accounts and board actions.
2. In public/connection.json set url to the project’s HTTPS origin and publishableKey to the public key beginning with sb_publishable_. Use only the publishable key. Never commit administrative credentials, session tokens, database passwords or secret keys.
3. Run npm ci, npm test and npm run build. This generates docs/ with relative asset paths and a .nojekyll file. Without a connection the static version explicitly shows a preview and prevents live submissions.
4. Push the project including docs/ to GitHub. In Settings under Pages choose Deploy from a branch, main and /docs. The project site will appear under your account's github.io domain at /academy-swap/.
5. Open the public site in two separate browser profiles, add reciprocal placements and check Requests. Remove the test listings afterward.

## Access and privacy

Create an account with a username and a unique password of at least 12 characters. Save them in a password manager. There is no email, third-party sign-in or password recovery. Usernames are case insensitive. Removing a listing leaves the account available. With no active listing, open My account to delete the account.

The browser uses Web Crypto PBKDF2-SHA256 with 600,000 iterations and a site and username salt. The resulting credential is itself a login secret. It goes to the Supabase account endpoint via HTTPS and must never be logged. The server stores a separate salted bcrypt verifier and pauses sign-in for five minutes after five failed attempts. A random session token is held in session storage. Only its digest is stored in the database, and sessions last up to seven days. Sign out to revoke the session. Use a trusted Pages account because project sites under the same account domain share browser storage.

Anyone with a placement can see other members’ listed names, academy choices and preferred contact methods. Membership and academy assignments are self-reported. The account username is separate from the public name. The board returns contact details only to the person who entered them and their accepted swap partner. In-app chat requires no external contact details. Accepting a request opens private chat and closes competing requests. Either person can end the swap and delete that conversation. Accepting does not change any official placement.

For a large audience, add registration rate limits and student verification. The database is intended for a small cohort. When upgrading an earlier GitHub listing, register on the same browser to keep it. The original hosted prototype uses a separate database.
