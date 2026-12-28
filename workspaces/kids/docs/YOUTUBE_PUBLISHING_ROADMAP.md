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

## Kids edition specifics
This edition is for adult creators making child-directed content. Require review of the made-for-kids audience designation, age appropriateness, rights, educational quality and any applicable disclosure before publishing. No child profiles, personalized targeting, child-data collection, or engagement optimization based on children. YouTube disables comments on made-for-kids videos; do not build a workaround. Do not prompt children for contact/purchases. Keep promotion truthful and age-appropriate. Use https://support.google.com/youtube/answer/9632097 and https://support.google.com/youtube/answer/10774223. No channel connection or upload is requested now.


## Implemented offline milestone
Completed local renders now have an adult-operated draft review form with title/description, topic labels, user-selectable real-frame thumbnail, a fixed made-for-kids audience and an adult review acknowledgment. A local ZIP contains the video, captions, thumbnail, rights/source records, metadata and hashes. Approval and upload status remain not approved/not uploaded; no external connector, comments, child-data tracking or marketing optimization. Real Windows/gateway/narration and content quality remain prerequisites to any production release.
