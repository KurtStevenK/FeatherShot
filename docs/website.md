# Website (feathershot.xyz)

The website is the static site in `hosting/public`. It is plain HTML, CSS and JavaScript with no build step. It is deployed to the Firebase project `feathershot` (Firebase Hosting, custom domain feathershot.xyz).

## Pages

- `index.html`: the home page (hero, features, downloads, verification guide).
- `linktree/`: the link page.
- `marketing/`: the press kit.
- `privacy/`, `support/`: legal and help pages.
- `404.html`: Firebase's default text (not translated).

## Languages (44)

- `i18n.js` lists the 44 languages (the same list as niiii.org) and the flag of each one: `FLAG_FOR`, with the flags in `FLAG_SVG` (ported from niiii's `Flag.tsx`).
- `i18n/en.json` is the source of all texts. Each other language has `i18n/<code>.json` with the same keys in the same order.
- In the markup, `data-i18n="key"` replaces an element's text. `data-i18n-alt`, `data-i18n-label`, `data-i18n-title` and `data-i18n-content` replace an attribute. Translations may use `<a>`, `<strong>`, `<em>`, `<code>`, `<span>` and `<br>`; the attributes of the English tags (href, class, id) are kept.
- To add or change a text: edit `en.json`, put the `data-i18n` attribute on the element, translate the key in every language file, then run

  ```
  node scripts/check-website-i18n.mjs
  ```

  It must print `0 errors`. It also checks the placeholders and tags, and that every `data-i18n` key exists.
- The translations are machine-made. They need a native speaker's review, most of all the low-resource languages and the privacy and support pages.

## Store badges

- `badges/app-store/<code>.svg`, `badges/mac-app-store/<code>.svg` and `badges/snap-store/<code>.svg` are the stores' own localized artwork: Apple's marketing toolbox and snapcraft.io. `BADGE_LANGS` in `i18n.js` lists the languages that have a file. A language without a file shows the English badge.
- Do not edit the badge artwork or make a localized badge yourself. Apple's rules keep "App Store" in English.
- The Chrome Web Store badge is the same English image in every language (Google's branding), so it stays English.

## Promo badge (Black Friday / Cyber Monday)

- `events.js` holds the promo moments, in Vienna time (CET, UTC+1 in late November), as fixed instants:
  - Black Friday from Friday 27 November 2026, 00:00;
  - Cyber Monday from Monday 30 November 2026, 00:00;
  - hidden from Tuesday 1 December 2026, 00:00.
- The page checks once a minute. Every visitor sees the change at the same moment, whatever their time zone.
- To change a date, edit the `Date.UTC(...)` constants (remember the UTC offset) and check with `window.FeatherShotPromo.kindFor(Date.parse('...'))` in the browser console.

## Feature icons

- The icons are inline SVG in `index.html`. Their outlines are `.draw` paths with `pathLength="1"`.
- `site.js` starts each card's draw animation once, when the card scrolls into view.
- `style.css` (`fs-neon`) cycles the icon colour through neon tones over 12 seconds; the glow follows the colour.
- With reduced motion, the icons stay still and keep their base colour.

## Release manifest (`releases/latest.json`)

- The release script `packaging/firebase/upload-releases.sh` writes this file at release time. The live site shows the same file, and the download links in the page come from it.
- Before every deploy, check that the repo copy matches the live one: `https://feathershot.xyz/releases/latest.json`. A stale copy would roll the download links back to an older release.

## Deploy

Check the preview first, then go live:

```
firebase hosting:channel:deploy <channel-name> --expires 1d --project feathershot
firebase deploy --only hosting --project feathershot
```

`firebase.json` sets the cache times: one hour for CSS, JavaScript and the translation files, one week for the store badges.

## Open items

- The press kit (`marketing/`) shows a developer note about `hosting/public/marketing/screenshots/`. It should be removed from the public page.
- The 404 page is Firebase's default text.
- Language switching happens in the browser, as on niiii.org. Search engines index the English version only.

## Store badges, platform pills and the footer aurora

- The four store badges are in the footer (`.footer-stores` in `index.html`). They wrap onto two lines on phones.
- The badges share the neon colour cycle of the feature icons (`fs-neon`). The platform pills stay grey. Each badge also has a light sweep (`fs-shine` on `::after`).
- `stores-glow.js` draws a WebGL aurora behind the footer badges. It runs only while the badges are on screen. It does nothing with reduced motion or when WebGL is missing, so the CSS effects still show.

## Neon halos on the feature icons (icons-glow.js)

- One WebGL canvas covers the features grid. Each frame it draws a small quad around every icon whose card the mouse is over (the halo eases in and out), using the icon's current neon colour (read from the `fs-neon` animation), so the shader only works around the icons.
- The canvas sits above the card backgrounds and below the icon tiles and the card text (`style.css`). The card hover lift uses `top`, not `transform`, so the halo stays visible when a card is hovered.
- It runs at about 30 frames a second, caps the pixel ratio at 1.5, and runs only while the grid is on screen. It is off with reduced motion and without WebGL.

## Event badges and public holidays (events.js)

- `events.js` decides the badge on the home page and on the linktree, one badge at a time. The badge styles are in `promo.css`.
- Dates are checked in the visitor's country time zone (Vienna without a country); promo events use fixed instants.
- The country comes from the chosen language and the browser's region for it (`de-CH` gives Switzerland). Without a region, the language's own country is used (`de` gives Austria). Languages without a country (English, Irish, Arabic, ...) show no holidays.
- Holiday rules: `MM-DD` is a fixed date, `E+n` is Western Easter plus n days, `O+n` is Orthodox Easter plus n days. Bulgaria, Greece, Romania, Russia and Ukraine use the Orthodox Easter.
- The table is generated: `node scripts/generate-holidays.mjs` writes the COUNTRIES block of `events.js` and the names in `holidays/en.json` and `holidays/<lang>.json` (keys `CC.id`). Change the generator, not the generated block. Then run `node scripts/check-website-i18n.mjs`.
- Black Friday: Friday 27 to Sunday 29 November 2026; Cyber Monday: Monday 30 November 2026 only (Vienna time). A page can still move an end with `data-cyber-until` on its badge; no page does now.
- Season events (`SEASON` in `events.js`), every year, one day each: Krampus 5 Dec (Austria), Nikolo 6 Dec (Austria, Germany, Switzerland, Poland, Czechia, Slovakia, Hungary, Slovenia, Croatia), the Advent Sundays (rule `A1` to `A4`; not in the Orthodox countries and Turkey), Christmas Eve 24 Dec (not Russia, Turkey), New Year's Eve and New Year. Labels are the i18n keys `event.*`, so they follow the visitor's language.
- Order: promo, then season event, then public holiday. On 1 January "Happy New Year" wins over the holiday name.
- Not included: lunar holidays (Eid, Chinese New Year, Ramadan, ...) and weekday-based bank holidays (for example the first Monday of May). Add them to the generator with a new rule type if needed.
- The holiday names are machine-made in every language except English; they need a native check.

## Feed (`/feed`) and the home page teaser

- `feed/index.html` is the feed page; `feed.js` and `feed.css` draw it. The home page shows the three newest posts ("Fresh from our channels", `data-feed="teaser"`).
- The feed shows 4 posts, then **Load more** adds 4 more. The filter chips show each channel with its number of posts, for example `YouTube (15)`; only channels with posts get a chip. The chosen channel is in the URL (`/feed#youtube`), so a filtered feed can be shared.
- Data: `feed/posts.json`, written by `node scripts/sync-feed.mjs`. Firebase runs it before every deploy (`predeploy` in `firebase.json`), and it never stops a deploy: an unreachable source keeps its old posts.
  - Automatic, no keys needed: YouTube (every Short and video: the channel RSS for the newest 15, the channel's Shorts and Videos tabs for the rest, with the date from each video's page; and every community post: text, pictures, carousels, polls and quizzes from the Posts tab), Pinterest (profile RSS), GitHub (releases). YouTube shows only "17 hours ago" for community posts, so their date is worked out at the first sync and then kept. The sources only list recent posts, so posts already in `posts.json` are kept and the feed grows with every run. Commit `posts.json` and `feed/media/` after a sync.
  - Facebook and Instagram, through Meta's official Graph API, when three environment variables are set for the deploy: `META_ACCESS_TOKEN` (a long-lived Page access token), `FB_PAGE_ID` (61597010128777) and `IG_USER_ID` (the Instagram business account id linked to the page). Without them both are skipped. To get them: make Instagram @feathershot.app a professional account and link it to the Facebook page; create an app at developers.facebook.com (type Business), add the permissions `pages_read_engagement`, `pages_show_list`, `instagram_basic`; in the Graph API Explorer get a user token for the page, exchange it for a long-lived one, then read the page token from `/me/accounts` and the Instagram id from `/<page-id>?fields=instagram_business_account`. Keep the token out of the repository: set it in the shell or CI that deploys.
  - Facebook without a token: the 49 posts up to 19 Dec 2026 were read from the page (facebook.com/feathershot.xyz) in the browser and are in `feed/manual.json`, with their pictures in `feed/media/facebook-<post id>*.jpg`. A post's link is `https://www.facebook.com/feathershot.xyz/posts/<post id>`; the id is the `target_id` of the post's "Bewerben" (boost) link. New Facebook posts: add them to `manual.json` the same way, or set the Meta token above.
  - Instagram without a token: the 11 posts of @feathershot.app up to 19 Dec 2026 were read the same way (caption from the post page's og:description, reels with their cover picture) and are in `feed/manual.json`. Read it while signed in as @feathershot.app: signed in as another account, the browser showed that account's profile instead.
  - By hand: TikTok, LinkedIn, X, Reddit and Product Hunt, and any post the sources miss. Add it to `feed/manual.json` (the file explains the fields), then run the script. A TikTok link alone gives the date (from the video id), but TikTok's oEmbed no longer returns the caption or cover (checked 19 Dec 2026), so the 11 videos up to then carry text, publish time and a saved cover read from each video page in the browser (`__UNIVERSAL_DATA_FOR_REHYDRATION__` → itemStruct desc, video.cover, createTime). Add new videos the same way.
- Pictures are saved to `feed/media/` by the script, so visitors load nothing from the social networks.
- YouTube player: a video plays right in the feed (and on its page) when its picture is clicked. Nothing loads from YouTube before that; then the video comes from youtube-nocookie.com. The privacy page says so (`privacy.videosH`, `privacy.videosText`).
- Post pages (`hosting/feed-pages.mjs`, run by `build-site.mjs`): every post gets its own page: `/feed/youtube/<videoId>`, `/feed/youtube/community/<postId>`, `/feed/pinterest/<pinId>`, `/feed/instagram/<code>`, `/feed/facebook/<id>`, `/feed/tiktok/<id>`, `/feed/github/<tag>` (v1.3.52 as `v1-3-52`, since a dot in the last part of a URL can make the hosting look for a file). A release's text comes from its entry in `CHANGELOG.md` ("## [1.3.52] - …"), because most GitHub releases have no notes of their own; the release notes on GitHub are the fallback. The page is built from the shell of `feed/index.html` (nav, footer), with the post's text, pictures, poll, the player, a VideoObject, SocialMediaPosting or (releases) BlogPosting in JSON-LD and two more posts. The post text stays in its own language, so each post has one URL (no language folders); `i18n.js` translates menus and labels in the browser. `sitemap.xml` lists every post page, videos with a `<video:video>` entry. The feed cards link their title and "Details" to these pages.
- `data-vars='{"platform":"YouTube"}'` on an element with `data-i18n` fills `{platform}` in its translation (`i18n.js`).
- To check the built site locally, run `node hosting/build-site.mjs` and open the `website-dist` preview (`hosting/dist` on port 8767).
- Brand colours and icons of the networks are in `PLATFORMS` in `feed.js`. To add a channel to the footer, copy one `<a class="social social-…">` link in the footer of every page and add a `.social-<name> { --brand: … }` rule in `style.css`.

## Footer (every page)

- Same markup on every page (`index`, `feed`, `support`, `privacy`, `marketing`): the five store badges with the aurora (`stores-glow.js`), then four columns (about with the social icons, product, stores, resources) and a bottom line. Change it on every page.
- The social icons carry their network's brand colour and fill with it on hover.

## Firefox Add-ons

- Live since December 2026 at https://addons.mozilla.org/firefox/addon/feathershot/ (Firefox 142 or later, desktop). The link has no language in it, so Mozilla shows the visitor's language.
- `firefox-addons-badge.svg` is our own badge (a puzzle piece, not Mozilla's logo), in the style of the other store badges. Mozilla's official "Get the add-on" artwork can replace it.
