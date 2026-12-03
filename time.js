// זמן UTC בפורמט של SQLite
export const utcNow = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
export const utcIn = sec => new Date(Date.now() + sec * 1000).toISOString().replace('T', ' ').slice(0, 19);
