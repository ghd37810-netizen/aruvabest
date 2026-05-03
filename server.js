const http = require('http');
const fs = require('fs').promises;
const path = require('path');
const url = require('url');

const PORT = 3001;
const ROOT = __dirname;
const USERS_DIR = path.join(ROOT, 'users');
const GAMES_DIR = path.join(ROOT, 'games');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8'
};

function sanitizeUsername(name) {
    return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
}

async function ensureUsersDirectory() {
    await fs.mkdir(USERS_DIR, { recursive: true });
}

async function ensureGamesDirectory() {
    await fs.mkdir(GAMES_DIR, { recursive: true });
}

function sendJson(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    });
    res.end(JSON.stringify(data, null, 2));
}

function sendFile(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(filePath)
        .then(data => {
            res.writeHead(200, { 'Content-Type': type });
            res.end(data);
        })
        .catch(() => {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Файл не найден');
        });
}

async function handleRegister(req, res) {
    let body = '';
    for await (const chunk of req) {
        body += chunk;
    }

    let user;
    try {
        user = JSON.parse(body);
    } catch (error) {
        return sendJson(res, 400, { success: false, message: 'Неверный JSON' });
    }

    // Use telegramId if available, otherwise username
    const identifier = user.telegramId ? user.telegramId : (user.username ? sanitizeUsername(user.username.trim()) : null);
    if (!identifier) {
        return sendJson(res, 400, { success: false, message: 'Требуется имя пользователя или Telegram ID' });
    }

    const fileName = user.telegramId ? `${identifier}.json` : `${identifier}.json`;
    const filePath = path.join(USERS_DIR, fileName);

    try {
        await ensureUsersDirectory();
        await fs.writeFile(filePath, JSON.stringify(user, null, 2), 'utf8');
        return sendJson(res, 200, { success: true, user });
    } catch (error) {
        console.error('Ошибка записи профиля:', error);
        return sendJson(res, 500, { success: false, message: 'Не удалось сохранить профиль', error: error.message });
    }
}

async function handleListUsers(req, res) {
    try {
        await ensureUsersDirectory();
        const files = await fs.readdir(USERS_DIR);
        const users = files.filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
        return sendJson(res, 200, { success: true, users });
    } catch (error) {
        return sendJson(res, 500, { success: false, message: 'Не удалось получить список пользователей' });
    }
}

async function handleGetUser(req, res, query) {
    const username = typeof query.username === 'string' ? query.username.trim() : '';
    if (!username) {
        return sendJson(res, 400, { success: false, message: 'Требуется имя пользователя' });
    }

    const safeName = sanitizeUsername(username);
    const filePath = path.join(USERS_DIR, `${safeName}.json`);

    try {
        const data = await fs.readFile(filePath, 'utf8');
        return sendJson(res, 200, { success: true, user: JSON.parse(data) });
    } catch (error) {
        return sendJson(res, 404, { success: false, message: 'Профиль не найден' });
    }
}

async function handleGetUserById(req, res, query) {
    const telegramId = typeof query.telegramId === 'string' ? query.telegramId.trim() : '';
    if (!telegramId) {
        return sendJson(res, 400, { success: false, message: 'Требуется Telegram ID' });
    }

    const filePath = path.join(USERS_DIR, `${telegramId}.json`);

    try {
        const data = await fs.readFile(filePath, 'utf8');
        return sendJson(res, 200, { success: true, user: JSON.parse(data) });
    } catch (error) {
        return sendJson(res, 404, { success: false, message: 'Профиль не найден' });
    }
}

async function handleSaveGame(req, res) {
    let body = '';
    for await (const chunk of req) {
        body += chunk;
    }

    let requestData;
    try {
        requestData = JSON.parse(body);
    } catch (error) {
        return sendJson(res, 400, { success: false, message: 'Неверный JSON' });
    }

    const { filePath, data } = requestData;
    if (!filePath || !data) {
        return sendJson(res, 400, { success: false, message: 'Требуются filePath и data' });
    }

    const fullPath = path.join(ROOT, filePath);
    if (!fullPath.startsWith(GAMES_DIR)) {
        return sendJson(res, 400, { success: false, message: 'Неверный путь файла' });
    }

    try {
        await ensureGamesDirectory();
        await fs.writeFile(fullPath, JSON.stringify(data, null, 2), 'utf8');
        return sendJson(res, 200, { success: true });
    } catch (error) {
        console.error('Ошибка сохранения игры:', error);
        return sendJson(res, 500, { success: false, message: 'Не удалось сохранить игру', error: error.message });
    }
}

async function handleSaveTournaments(req, res) {
    let body = '';
    for await (const chunk of req) {
        body += chunk;
    }

    let requestData;
    try {
        requestData = JSON.parse(body);
    } catch (error) {
        return sendJson(res, 400, { success: false, message: 'Неверный JSON' });
    }

    const { data } = requestData;
    if (!data) {
        return sendJson(res, 400, { success: false, message: 'Требуются data' });
    }

    const filePath = path.join(ROOT, 'tournaments.json');

    try {
        await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
        return sendJson(res, 200, { success: true });
    } catch (error) {
        console.error('Ошибка сохранения турниров:', error);
        return sendJson(res, 500, { success: false, message: 'Не удалось сохранить турниры', error: error.message });
    }
}

const server = http.createServer(async (req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
        });
        return res.end();
    }

    if (pathname === '/' || pathname === '/sg.html') {
        return sendFile(res, path.join(ROOT, 'sg.html'));
    }

    if (pathname === '/register' && req.method === 'POST') {
        return handleRegister(req, res);
    }

    if (pathname === '/users' && req.method === 'GET') {
        return handleListUsers(req, res);
    }

    if (pathname === '/user' && req.method === 'GET') {
        return handleGetUser(req, res, parsedUrl.query);
    }

    if (pathname === '/user-by-id' && req.method === 'GET') {
        return handleGetUserById(req, res, parsedUrl.query);
    }

    if (pathname === '/save-game' && req.method === 'POST') {
        return handleSaveGame(req, res);
    }

    if (pathname === '/save-tournaments' && req.method === 'POST') {
        return handleSaveTournaments(req, res);
    }

    const staticPath = path.join(ROOT, pathname);
    if (staticPath.startsWith(ROOT) && pathname !== '/server.js') {
        return sendFile(res, staticPath);
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ success: false, message: 'Не найдено' }));
});

server.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
    console.log('При регистрации файлы будут писаться в папку users/');
});
