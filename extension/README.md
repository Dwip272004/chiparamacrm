# Chiparama Capture (Chrome extension)

Adds the LinkedIn profiles you are looking at to the CRM, with a tag and/or a job.

## Install (once per person)
1. Make sure `config.js` is in this folder (copy `config.example.js` and fill in the two public values from the web app's environment).
2. Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose this folder.
3. Pin the icon, click it, and sign in with your CRM account. Viewers cannot save.

## Use
1. Open a LinkedIn Recruiter activity, pipeline or search page (or one profile). Scroll so the rows load.
2. Click the icon. The people on screen are added to your list. Move to the next page and click again.
3. Pick a job and/or type a tag, then **Save to portal**.

List pages in Recruiter only expose the Recruiter link. To get someone's public `/in/` link (SignalHire needs it), open their profile and click the icon again.

## Enrich (admin)
Portal → **Enrichment** → **Download CSV** → run it through SignalHire → **Upload results**.
Matching people get the new email and phone, and their requests close automatically.

## Note
The extension only reads the page you have open when you click it. It does not click, scroll or page through LinkedIn.
LinkedIn's User Agreement restricts tools that copy profile data, so use it at a human pace.
