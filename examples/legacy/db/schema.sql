CREATE TABLE builds (
  id INTEGER PRIMARY KEY,
  commit_sha CHAR(40) NOT NULL,
  title VARCHAR(40)
);

CREATE TABLE commits (
  hash CHAR(40) PRIMARY KEY
);
