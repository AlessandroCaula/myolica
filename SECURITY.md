# Security

## Reporting a problem

Please don't open a public issue for a security problem. Report it privately on GitHub instead: the repository's
**Security** tab → **Report a vulnerability**. Say what you found, how to reproduce it and what it lets someone do.
I'll reply as soon as I can and credit you in the fix, unless you'd rather not be named.

Only the latest release gets fixes.

## What counts

Myolica runs a small server on your computer, keeps your API keys and shows data from the internet. A problem is
anything that breaks what it promises:

- Something other than your own computer can reach the dashboard or change it: another device, or a website open in
  your browser.
- An API key leaves your computer, or reaches the page, a log or an exported layout.
- Data from a feed, an API or an image is run as code, or shown as anything but text and pictures.
- The Mac app starts, opens or runs something it shouldn't.

Not a security problem in Myolica:

- A widget's data source being wrong, slow or gone.
- What a widget does: widgets are trusted code, like any program you install, so one you write or copy in can do
  anything you can.
- Making the server reachable from other devices yourself (it only listens on `127.0.0.1`).
