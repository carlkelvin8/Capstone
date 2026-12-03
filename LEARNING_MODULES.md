# Subject modules, lesson materials and activities

## Authoring and access

- Teacher: **Learning Content → Subject Modules → Add Subject Module**. Select the subject and grade, add objectives, then save. A game world is optional.
- Open a module and choose **Add Lesson**. Add instructions and lesson notes, select multiple files, and save. Remove detaches a file from the lesson; it does not erase the uploaded object.
- Open a lesson and choose **Add Learning Activity** to author matching, sorting or multiple choice practice linked to that lesson. Activity results use the existing verified mini-game attempt and reward flow.
- Publish both the module and its lessons. Students open **Modules** in the student navigation, choose a subject module, read lessons, open files and launch practice. A standalone module does not require a quest or game world.
- Admin: **Learning Content** shows all subject modules and authors, including drafts. **Manage module** opens the shared authoring screens with admin access. **Admin Content** in that workspace returns to the admin catalog.
- Teachers manage their own modules and lessons; admins can manage every author's content. Students can read only published lessons in published modules for enrolled subjects or explicit classroom module assignments. New uploaded files enforce those same checks on every read.

## Files and storage

Supported uploads: PDF; PNG, JPG/JPEG, WEBP, GIF; DOCX, PPTX, XLSX; TXT; MP4/WebM video; MP3/WAV/OGG audio. Documents, images and audio allow up to 25 MB each; videos allow up to 100 MB each. A lesson supports up to 30 attachments/resource links. MIME type, extension, signatures and Office package entries are validated on the server. Macro-enabled Office formats and executable uploads are not supported.

Images, videos and audio display in the lesson. PDF opens in the browser's viewer where supported. Office files download for opening in the student's document app. External http(s) resource links open separately.

In SQLite mode, new files live in `.data/learning-assets/`, outside `public/`, and are served by `/api/learning-assets/[owner]/[name]`. Back up this directory alongside the database and use persistent disk storage for the application host. Existing legacy `image_url` and public attachments retain their existing storage behavior.

For Supabase deployments, apply `supabase/migrations/20261203000002_lesson_media_storage.sql` using the project's normal migration process. It provisions a private `lesson-media` bucket with allowed types and a 100 MB ceiling. The server requires the existing `SUPABASE_SERVICE_ROLE_KEY` to write/read specific storage objects after application authorization. No bucket public-read policy is added. This migration is prepared in source; it has not been applied to a remote project.

Uploads use a route handler rather than the small default Server Action body limit. Hosting proxies must also permit the desired multipart upload size. Media responses support byte ranges for video/audio seeking and disable shared caching.

## Verification

`pnpm test -- src/modules/learning-content src/modules/mini-games/__tests__` covers teacher ownership, admin visibility, enrolled and unrelated subjects, publication gating, actual private PDF bytes, upload validation, multiple-file authoring, removal, and playable media rendering. SQLite integration fixtures use a separate temporary database; existing local school data is not reset.

`pnpm typecheck`, `pnpm lint`, and `pnpm build` validate application integration. Build checks can use `DATABASE_PROVIDER=sqlite` and a temporary `SQLITE_DB_PATH`; a passing local build does not validate remote Supabase policies or hosting upload limits.
