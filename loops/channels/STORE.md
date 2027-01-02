# Chrome Web Store listing for "Tuned for YouTube"

**Not submitted.** The owner approved a public listing on one condition: the trial with real channels (README.md, "Trying it with real channels") passes first.

The store's API [cannot create a new item](https://developer.chrome.com/docs/webstore/using-api), so the first version is uploaded in the
[developer dashboard](https://chrome.google.com/webstore/devconsole), from the account that publishes YouTube Shorts & Playables Remover. Later versions can go through the API.

```
node scripts/build-extension.mjs --store tuned-for-youtube-store.zip
npx wrangler dev --local --port 8787 &
SCALE=1 node qa/youtube-channels.mjs shots
```

Screenshot (one is required): `3-channels.png`, our own page with the real extension and made-up channels. The rest of that folder is test data: its YouTube
pages are a stand-in and must not be used. A picture on YouTube itself has to come from the real trial, with names the owner agrees to show.

## Store listing

- Category: Tools. Language: English. Website: https://justtuned.com/feeds
- Name and summary come from `manifest.json`.

Description:

> Do you keep a YouTube channel for each interest so the recommendations stay apart? Then you know the routine: find a video, open the account menu, switch, find the video again.
>
> Tuned opens it in the right channel for you.
>
> • Point at a video on YouTube, press "Watch in…" and pick the channel
> • See which channel is watching, on every YouTube page
> • Say what each channel is for, and find it by interest (Alt+W)
> • Checks with YouTube that the switch happened before the video opens. If it did not, nothing plays
> • Watch privately, in YouTube's privacy-enhanced player, when a video should count for none of them
>
> What it does not do
> • YouTube has one active channel per browser profile, so switching in one tab changes the others. Tuned tells you when that happened
> • It does not read or change your recommendations or your YouTube history. If you tell a Tuned feed that it may learn from a channel, it notes the videos you watch half of there, on your computer. That is off until you turn it on
> • It works with channels you are already signed in to. It never asks for a password
>
> Set up: open justtuned.com/feeds, choose "Bring them here", then "Show my channels". Until you press that, the extension does nothing.
>
> Channel names stay in your browser. Nothing is sent to our server.
>
> Made by Tuned. Not affiliated with or endorsed by YouTube or Google.

## Privacy tab

- Single purpose: Open a YouTube video in the channel the person chooses, among the channels they are already signed in to.
- `storage`: Keeps the list of channel names and which interest each is for, on this computer.
- Site access, youtube.com: Shows which channel is active, adds "Watch in…" to videos, and reads the list behind YouTube's own account menu to switch and to check the switch.
- Site access, justtuned.com/feeds: The page where the person connects and says what each channel is for.
- Remote code: No.
- Data: tick "Personally identifiable information" (channel names, account address). The store asks for
  [disclosure even when data stays on the computer](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq). Since 0.2.0 tick "Web history" too: with a feed told to learn, the videos watched are noted on the computer. Read the other boxes' wording in the dashboard before leaving them empty.
- Certifications: not sold, not used for unrelated purposes, not used for credit. All three are true of this code.
- Privacy policy: https://justtuned.com/privacy

## Note for the reviewer

> Needs a Google account with two or more YouTube channels. 1. Sign in to YouTube. 2. Open https://justtuned.com/feeds, press "Bring them here", then "Show my channels". 3. On youtube.com, point at any video and press "Watch in…".
