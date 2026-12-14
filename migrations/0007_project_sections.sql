-- Free-form project case-study sections (heading, caption, screenshots or a video) and a custom label above the title.
ALTER TABLE projects ADD COLUMN sections TEXT NOT NULL DEFAULT '[]';
ALTER TABLE projects ADD COLUMN eyebrow TEXT NOT NULL DEFAULT '';
