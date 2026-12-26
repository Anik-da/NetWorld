const path = require('path');
const Database = require('better-sqlite3');

function createWorldState(dbFile) {
  const db = dbFile ? new Database(dbFile) : new Database(path.join(__dirname, '../database.sqlite'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      headline TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      location TEXT DEFAULT '',
      profession TEXT DEFAULT '',
      skills TEXT DEFAULT '',
      interests TEXT DEFAULT '',
      avatar_style TEXT DEFAULT 'default',
      avatar_colors TEXT DEFAULT '[]',
      profile_picture TEXT DEFAULT '',
      status TEXT DEFAULT 'online',
      status_message TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS regions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 50,
      world_x INTEGER NOT NULL DEFAULT 0,
      world_z INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_locations (
      user_id TEXT PRIMARY KEY,
      region_id TEXT NOT NULL,
      x REAL NOT NULL DEFAULT 0,
      y REAL NOT NULL DEFAULT 0,
      z REAL NOT NULL DEFAULT 0,
      rotation_y REAL NOT NULL DEFAULT 0,
      animation TEXT DEFAULT 'idle',
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (region_id) REFERENCES regions(id)
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      region_id TEXT,
      connected_at INTEGER NOT NULL,
      last_heartbeat INTEGER NOT NULL,
      socket_id TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (region_id) REFERENCES regions(id)
    );

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      friend_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (friend_id) REFERENCES users(id),
      UNIQUE(user_id, friend_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      recipient_id TEXT,
      body TEXT NOT NULL,
      type TEXT DEFAULT 'text',
      read_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (sender_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      host_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      start_time INTEGER NOT NULL,
      end_time INTEGER,
      is_live INTEGER DEFAULT 0,
      slide_title TEXT DEFAULT '',
      slide_body TEXT DEFAULT '',
      audience_mic_enabled INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (host_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS event_participants (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS event_questions (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      body TEXT NOT NULL,
      upvotes INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT DEFAULT '',
      data_json TEXT DEFAULT '{}',
      read_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Safe schema migrations for existing SQLite files
  const eventCols = db.prepare(`PRAGMA table_info(events)`).all().map((c) => c.name);
  if (!eventCols.includes('slide_title')) db.exec(`ALTER TABLE events ADD COLUMN slide_title TEXT DEFAULT ''`);
  if (!eventCols.includes('slide_body')) db.exec(`ALTER TABLE events ADD COLUMN slide_body TEXT DEFAULT ''`);
  if (!eventCols.includes('audience_mic_enabled')) db.exec(`ALTER TABLE events ADD COLUMN audience_mic_enabled INTEGER DEFAULT 1`);

  const insertUser = db.prepare(`INSERT INTO users (id, email, password_hash, display_name, headline, bio, location, profession, skills, interests, avatar_style, avatar_colors, profile_picture, status, status_message, created_at, updated_at) VALUES (@id, @email, @password_hash, @display_name, @headline, @bio, @location, @profession, @skills, @interests, @avatar_style, @avatar_colors, @profile_picture, @status, @status_message, @created_at, @updated_at)`);
  const getUserByEmail = db.prepare('SELECT * FROM users WHERE lower(email) = lower(@email)');
  const getUserById = db.prepare('SELECT * FROM users WHERE id = @id');
  const updateUser = db.prepare(`UPDATE users SET headline=@headline, bio=@bio, location=@location, profession=@profession, skills=@skills, interests=@interests, avatar_style=@avatar_style, avatar_colors=@avatar_colors, profile_picture=@profile_picture, status=@status, status_message=@status_message, updated_at=@updated_at WHERE id=@id`);
  const getAllUsers = db.prepare('SELECT * FROM users ORDER BY display_name ASC');

  const insertRegion = db.prepare(`INSERT OR IGNORE INTO regions (id, name, type, capacity, world_x, world_z, is_active, created_at) VALUES (@id, @name, @type, @capacity, @world_x, @world_z, @is_active, @created_at)`);
  const getRegion = db.prepare('SELECT * FROM regions WHERE id = @id');
  const getAllRegions = db.prepare('SELECT * FROM regions WHERE is_active = 1');
  const updateRegionPopulation = db.prepare(`UPDATE regions SET capacity = @capacity WHERE id = @id`);
  const setRegionActive = db.prepare(`UPDATE regions SET is_active = @is_active WHERE id = @id`);

  const upsertUserLocation = db.prepare(`INSERT INTO user_locations (user_id, region_id, x, y, z, rotation_y, animation, updated_at) VALUES (@user_id, @region_id, @x, @y, @z, @rotation_y, @animation, @updated_at) ON CONFLICT(user_id) DO UPDATE SET region_id=@region_id, x=@x, y=@y, z=@z, rotation_y=@rotation_y, animation=@animation, updated_at=@updated_at`);
  const getUserLocation = db.prepare('SELECT * FROM user_locations WHERE user_id = @id');
  const getLocationsInRegion = db.prepare('SELECT * FROM user_locations WHERE region_id = @region_id');
  const deleteUserLocation = db.prepare('DELETE FROM user_locations WHERE user_id = @id');

  const upsertUserSession = db.prepare(`INSERT INTO user_sessions (id, user_id, region_id, connected_at, last_heartbeat, socket_id) VALUES (@id, @user_id, @region_id, @connected_at, @last_heartbeat, @socket_id) ON CONFLICT(id) DO UPDATE SET region_id=@region_id, last_heartbeat=@last_heartbeat, socket_id=@socket_id`);
  const getUserSession = db.prepare('SELECT * FROM user_sessions WHERE id = @id');
  const deleteUserSession = db.prepare('DELETE FROM user_sessions WHERE id = @id');

  const insertConnection = db.prepare(`INSERT INTO connections (id, user_id, friend_id, status, created_at) VALUES (@id, @user_id, @friend_id, @status, @created_at)`);
  const updateConnectionStatus = db.prepare(`UPDATE connections SET status = @status WHERE id = @id`);
  const getConnectionById = db.prepare(`SELECT * FROM connections WHERE id = @id`);
  const getConnections = db.prepare(`SELECT * FROM connections WHERE user_id = @user_id OR friend_id = @user_id`);
  const getConnection = db.prepare(`SELECT * FROM connections WHERE (user_id = @user_id AND friend_id = @friend_id) OR (user_id = @friend_id AND friend_id = @user_id)`);

  const insertMessage = db.prepare(`INSERT INTO messages (id, conversation_id, sender_id, recipient_id, body, type, read_at, created_at) VALUES (@id, @conversation_id, @sender_id, @recipient_id, @body, @type, @read_at, @created_at)`);
  const getMessages = db.prepare(`SELECT * FROM messages WHERE conversation_id = @conversation_id ORDER BY created_at ASC LIMIT 200`);
  const getConversationsForUser = db.prepare(`
    SELECT m.* FROM messages m
    INNER JOIN (
      SELECT conversation_id, MAX(created_at) AS max_ts
      FROM messages
      WHERE sender_id = @user_id OR recipient_id = @user_id OR type = 'group' OR conversation_id = 'global'
      GROUP BY conversation_id
    ) latest ON m.conversation_id = latest.conversation_id AND m.created_at = latest.max_ts
    ORDER BY m.created_at DESC
  `);

  const insertEvent = db.prepare(`INSERT INTO events (id, title, description, host_id, room_id, start_time, end_time, is_live, slide_title, slide_body, audience_mic_enabled, created_at) VALUES (@id, @title, @description, @host_id, @room_id, @start_time, @end_time, @is_live, @slide_title, @slide_body, @audience_mic_enabled, @created_at)`);
  const getEventById = db.prepare('SELECT * FROM events WHERE id = @id');
  const getEvents = db.prepare('SELECT * FROM events ORDER BY is_live DESC, start_time DESC');
  const updateEventLive = db.prepare(`UPDATE events SET is_live=@is_live, slide_title=@slide_title, slide_body=@slide_body, audience_mic_enabled=@audience_mic_enabled WHERE id=@id`);
  const joinEvent = db.prepare(`INSERT OR IGNORE INTO event_participants (id, event_id, user_id, joined_at) VALUES (@id, @event_id, @user_id, @joined_at)`);
  const getEventParticipantCount = db.prepare(`SELECT COUNT(*) AS count FROM event_participants WHERE event_id = @event_id`);

  const insertEventQuestion = db.prepare(`INSERT INTO event_questions (id, event_id, user_id, author_name, body, upvotes, created_at) VALUES (@id, @event_id, @user_id, @author_name, @body, 0, @created_at)`);
  const getEventQuestions = db.prepare(`SELECT * FROM event_questions WHERE event_id = @event_id ORDER BY upvotes DESC, created_at ASC`);
  const upvoteEventQuestion = db.prepare(`UPDATE event_questions SET upvotes = upvotes + 1 WHERE id = @id`);

  const insertNotification = db.prepare(`INSERT INTO notifications (id, user_id, type, title, body, data_json, read_at, created_at) VALUES (@id, @user_id, @type, @title, @body, @data_json, NULL, @created_at)`);
  const getNotifications = db.prepare(`SELECT * FROM notifications WHERE user_id = @user_id ORDER BY created_at DESC LIMIT 50`);
  const markNotificationsRead = db.prepare(`UPDATE notifications SET read_at = @read_at WHERE user_id = @user_id AND read_at IS NULL`);

  return {
    db,
    insertUser: (u) => insertUser.run(u),
    getUserByEmail: (e) => getUserByEmail.get(e),
    getUserById: (i) => getUserById.get(i),
    updateUser: (u) => updateUser.run(u),
    getAllUsers: () => getAllUsers.all(),
    insertRegion: (r) => insertRegion.run(r),
    getRegion: (r) => getRegion.get(r),
    getAllRegions: () => getAllRegions.all(),
    updateRegionPopulation: (r) => updateRegionPopulation.run(r),
    setRegionActive: (r) => setRegionActive.run(r),
    upsertUserLocation: (l) => upsertUserLocation.run(l),
    getUserLocation: (i) => getUserLocation.get(i),
    getLocationsInRegion: (r) => getLocationsInRegion.all(r),
    deleteUserLocation: (i) => deleteUserLocation.run(i),
    upsertUserSession: (s) => upsertUserSession.run(s),
    getUserSession: (i) => getUserSession.get(i),
    deleteUserSession: (i) => deleteUserSession.run(i),
    insertConnection: (c) => insertConnection.run(c),
    updateConnectionStatus: (c) => updateConnectionStatus.run(c),
    getConnectionById: (c) => getConnectionById.get(c),
    getConnections: (c) => getConnections.all(c),
    getConnection: (c) => getConnection.get(c),
    insertMessage: (m) => insertMessage.run(m),
    getMessages: (m) => getMessages.all(m),
    getConversationsForUser: (u) => getConversationsForUser.all(u),
    insertEvent: (e) => insertEvent.run({ slide_title: '', slide_body: '', audience_mic_enabled: 1, ...e }),
    getEventById: (e) => getEventById.get(e),
    getEvents: () => getEvents.all(),
    updateEventLive: (e) => updateEventLive.run(e),
    joinEvent: (e) => joinEvent.run(e),
    getEventParticipantCount: (e) => getEventParticipantCount.get(e).count,
    insertEventQuestion: (q) => insertEventQuestion.run(q),
    getEventQuestions: (e) => getEventQuestions.all(e),
    upvoteEventQuestion: (q) => upvoteEventQuestion.run(q),
    insertNotification: (n) => insertNotification.run({ body: '', data_json: '{}', ...n }),
    getNotifications: (u) => getNotifications.all(u),
    markNotificationsRead: (u) => markNotificationsRead.run(u),
  };
}

module.exports = { createWorldState };

const defaultState = createWorldState();
Object.keys(defaultState).forEach((k) => {
  if (k !== 'db') module.exports[k] = defaultState[k];
});
