# Roadmap: YouTube publishing and distribution

This is a future milestone **after** the creative engine is reliable and the creator has validated real gateway, narration, captions, and visual quality on the target PC. Current MVP does not connect to or publish to a YouTube channel.

## User experience
One natural-language idea or complete story → researched brief → script and storyboard → production team → narration and audio rights review → rendered video and QC → publication package → creator reviews and explicitly approves the exact video, destination channel, visibility and schedule → uploader verifies the result.

## Publication package (offline first)
- Evidence-based topic/keyword research; relevant search terms and viewer intent, not fabricated volume or promises of virality.
- Generate several honest titles, descriptions with source links and required asset attribution, a small set of relevant tags, chapter times where appropriate, captions and accessible language metadata.
- Generate editable thumbnail variants from original art or cleared frame grabs; compare readability at mobile size and ensure thumbnails accurately represent content.
- Preview final video, subtitle track, description, thumbnail, selected account/channel, audience designation, license and disclosures, visibility and scheduled release. User explicitly approves each final package. If any material part changes after approval, request a fresh confirmation. Default to private draft; no public upload until approved.
- Save the package manifest and review status locally, including source and permission records and checksums; exclude secrets, unpublished videos and unlicensed assets from the public GitHub repo.

## Connector roadmap
Use official YouTube Data API v3 and OAuth 2.0 for owner-authorized actions. Keep tokens in a private local credential store, do not put them in public code/manifest/UI logs. Verify selected channel. Implement resumable upload with duplicate detection, retry handling, quota/rate limit awareness, verified video ID and processing status. Support metadata, allowed custom thumbnail, approved caption upload and permitted publishing schedule. Re-check current API and channel requirements before implementation. An approval does not bypass platform restrictions.
- https://developers.google.com/youtube/data/guides/authentication
- https://developers.google.com/youtube/v3/docs/videos/insert
- https://developers.google.com/youtube/v3/docs/thumbnails/set
- https://developers.google.com/youtube/v3/docs/captions/insert
- https://developers.google.com/youtube/data/guides/quota_and_compliance_audits
- https://support.google.com/youtube/answer/146402 (titles, descriptions and thumbnails matter more than tags)

## Post-publication
When available and authorized, read creator analytics to learn what genuinely worked, with a dashboard of impressions, click-through, retention, and viewer questions. Prepare marketing copy, suggested replies to real comments and moderation recommendations for adult/general content. Posting a reply or outreach must be approved by the owner; never generate fake engagement, spam, mass unsolicited comments, misleading clickbait, or use copied protected footage/music. Do not assume another account's permissions.

## General edition specifics
Allow creator to select accurate audience designation and applicable disclosure of synthetic media. Comments support is optional and approval-gated. No upload or channel connection is requested now; implement in later milestone.


## Implemented offline milestone
A completed local render now exposes a draft review form with editable title, description, storyboard-derived keyword suggestions, actual frame thumbnail, audience and required review warnings. The ZIP includes video/captions/thumbnail, review metadata, rights records and SHA-256 hashes; each revision is a new unapproved draft. No claim of actual SEO research, upload, public availability, compliance or monetization. Real gateway and speech service verification, clean Windows testing, connector authorization and explicit approval of the exact package remain prerequisites.
