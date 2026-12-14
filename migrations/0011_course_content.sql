-- Lesson content (text, image, video and quiz blocks) for each course, edited from the admin Courses screen.
-- One row per course. The course details themselves stay in site_content under the key "courses".
CREATE TABLE IF NOT EXISTS course_content (
  course_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
