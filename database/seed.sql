INSERT INTO donors (display_name, blood_group, area, available, is_sample, sample_key)
VALUES
  ('Alex (sample)', 'O+', 'Northside', 1, 1, 'sample-1'),
  ('Jamie (sample)', 'A-', 'Lakeside', 1, 1, 'sample-2'),
  ('Casey (sample)', 'B+', 'Northside', 1, 1, 'sample-3'),
  ('Morgan (sample)', 'AB+', 'Riverside', 1, 1, 'sample-4'),
  ('Riley (sample)', 'O-', 'Lakeside', 0, 1, 'sample-5'),
  ('Taylor (sample)', 'A+', 'Riverside', 1, 1, 'sample-6')
ON CONFLICT(sample_key) DO NOTHING;
