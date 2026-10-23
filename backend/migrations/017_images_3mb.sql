-- Images: the upload limit goes from 1 MB to 3 MB (platform/images.MaxBytes).
ALTER TABLE images DROP CONSTRAINT images_size_check;
ALTER TABLE images ADD CONSTRAINT images_size_check CHECK (size BETWEEN 1 AND 3145728);
