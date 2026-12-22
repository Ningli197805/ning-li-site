# Ning Li personal site

This directory is a self-contained static website for GitHub Pages.

## Publishing

1. Create a GitHub repository.
2. Push this directory as the repository root.
3. In repository Settings → Pages, choose **Deploy from a branch**.
4. Select the main branch and the repository root (`/`).
5. Save and wait for the GitHub Pages deployment to finish.

No build command, Node runtime, database, server middleware or GitHub Actions workflow is required.

## Site structure

- `/`: Chinese homepage
- `/about/`: Chinese profile, career phases and earlier experience
- `/career/clients/`: Chinese anonymised global-dairy client case
- `/en/`: English homepage
- `/en/about/`: English profile, career phases and earlier experience
- `/en/career/clients/`: English anonymised global-dairy client case
- `/marathon/`: Chinese marathon pages
- `/marathon/wuxi-2020/`: Chinese Wuxi Marathon first-marathon story and photo gallery
- `/marathon/shanghai-2020/`: Chinese Shanghai Marathon second-marathon story and photo gallery
- `/en/marathon/`: English marathon pages
- `/en/marathon/wuxi-2020/`: English Wuxi Marathon first-marathon story and photo gallery
- `/en/marathon/shanghai-2020/`: English Shanghai Marathon second-marathon story and photo gallery
- `/practices/`: Chinese leading-practice page
- `/en/practices/`: English leading-practice page
- `/zone/`: Chinese private-area gate; unlocks a directory table linking to the encrypted bilingual HRSSC briefing and public MP4 videos
- `/en/zone/`: English private-area gate for the same directory, encrypted briefing and public MP4 videos
- `/credits.html`: photo sources and usage boundaries

## Current boundaries

- The client case is anonymised as a globally leading dairy group. The public page does not show the client's name, logo or brand links.
- The formal portrait, work photograph and marathon photograph were supplied by Ning Li. Photographer, event-organizer and race-photo permissions must be confirmed before public deployment.
- The HTML briefing is encrypted, and the publish root ships no username, password or plaintext HTML.
  The two videos under `assets/zone/media/` are intentionally unencrypted public MP4 files for reliable mobile streaming;
  anyone with their URLs can watch them without logging in.
- The rest of the site uses a mail link. It does not process form submissions, payments or sensitive data.
- The custom domain is configured through `CNAME` as `ning-li.com`.
