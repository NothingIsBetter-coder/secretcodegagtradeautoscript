const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// База данных
const db = new sqlite3.Database('./database/orders.db');

// Инициализация базы данных
db.serialize(() => {
    // Таблица заказов
    db.run(`CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        pets TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        total_price REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME,
        bot_username TEXT,
        discord_webhook TEXT
    )`);

    // Таблица питомцев
    db.run(`CREATE TABLE IF NOT EXISTS pets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        available INTEGER DEFAULT 1,
        image_url TEXT
    )`);

    // Таблица ботов
    db.run(`CREATE TABLE IF NOT EXISTS bots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        status TEXT DEFAULT 'available',
        last_used DATETIME,
        total_orders INTEGER DEFAULT 0
    )`);

    // Добавляем тестовые данные питомцев (бесплатные в тестовом режиме)
    const pets = [
        { name: 'Corrupted Kitsune', price: 0, image_url: '/images/corrupted-kitsune.png' },
        { name: 'Kitsune', price: 0, image_url: '/images/kitsune.png' },
        { name: 'Spinosaurus', price: 0, image_url: '/images/spinosaurus.png' },
        { name: 'T-Rex', price: 0, image_url: '/images/t-rex.png' },
        { name: 'Disco Bee', price: 0, image_url: '/images/disco-bee.png' },
        { name: 'Butterfly', price: 0, image_url: '/images/butterfly.png' },
        { name: 'Mimic Octopus', price: 0, image_url: '/images/mimic-octopus.png' },
        { name: 'Queen Bee', price: 0, image_url: '/images/queen-bee.png' },
        { name: 'Fennec Fox', price: 0, image_url: '/images/fennec-fox.png' },
        { name: 'Dragonfly', price: 0, image_url: '/images/dragonfly.png' },
        { name: 'Raccoon', price: 0, image_url: '/images/raccoon.png' },
        { name: 'Red Fox', price: 0, image_url: '/images/red-fox.png' },
        { name: 'French Fry Ferret', price: 0, image_url: '/images/french-fry-ferret.png' }
    ];

    pets.forEach(pet => {
        db.run(`INSERT OR IGNORE INTO pets (name, price, image_url) VALUES (?, ?, ?)`, 
            [pet.name, pet.price, pet.image_url]);
    });

    // Добавляем тестовых ботов
    const bots = [
        { username: 'GAG_Bot_1' },
        { username: 'GAG_Bot_2' },
        { username: 'GAG_Bot_3' }
    ];

    bots.forEach(bot => {
        db.run(`INSERT OR IGNORE INTO bots (username) VALUES (?)`, [bot.username]);
    });
});

// API Routes

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        success: true, 
        message: 'Сервер работает',
        timestamp: new Date().toISOString()
    });
});

// Получить всех питомцев
app.get('/api/pets', (req, res) => {
    db.all('SELECT * FROM pets WHERE available = 1', (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ success: true, pets: rows });
    });
});

// Создать новый заказ
app.post('/api/orders', (req, res) => {
    const { username, pets, quantity, total_price } = req.body;
    
    if (!username || !pets || !quantity || !total_price) {
        return res.status(400).json({ error: 'Все поля обязательны' });
    }

    const orderId = uuidv4();
    const petsJson = JSON.stringify(pets);

    // Найти доступного бота
    db.get('SELECT * FROM bots WHERE status = "available" ORDER BY last_used ASC LIMIT 1', (err, bot) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }

        if (!bot) {
            return res.status(503).json({ error: 'Нет доступных ботов' });
        }

        // Создать заказ
        db.run(`INSERT INTO orders (id, username, pets, quantity, total_price, bot_username) 
                VALUES (?, ?, ?, ?, ?, ?)`, 
            [orderId, username, petsJson, quantity, total_price, bot.username], function(err) {
                if (err) {
                    return res.status(500).json({ error: err.message });
                }

                // Обновить статус бота
                db.run('UPDATE bots SET status = "busy", last_used = CURRENT_TIMESTAMP WHERE username = ?', 
                    [bot.username]);

                res.json({
                    success: true,
                    order_id: orderId,
                    bot_username: bot.username,
                    message: 'Заказ создан успешно'
                });
            });
    });
});

// Получить статус заказа
app.get('/api/orders/:orderId', (req, res) => {
    const { orderId } = req.params;
    
    db.get('SELECT * FROM orders WHERE id = ?', [orderId], (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        if (!row) {
            return res.status(404).json({ error: 'Заказ не найден' });
        }
        
        res.json({ success: true, order: row });
    });
});

// Обновить статус заказа
app.put('/api/orders/:orderId/status', (req, res) => {
    const { orderId } = req.params;
    const { status } = req.body;
    
    db.run('UPDATE orders SET status = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?', 
        [status, orderId], function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            
            if (this.changes === 0) {
                return res.status(404).json({ error: 'Заказ не найден' });
            }
            
            // Если заказ завершен, освободить бота
            if (status === 'completed') {
                db.get('SELECT bot_username FROM orders WHERE id = ?', [orderId], (err, order) => {
                    if (order && order.bot_username) {
                        db.run('UPDATE bots SET status = "available", total_orders = total_orders + 1 WHERE username = ?', 
                            [order.bot_username]);
                    }
                });
            }
            
            res.json({ success: true, message: 'Статус обновлен' });
        });
});

// Обновить статус бота
app.put('/api/bots/:username/status', (req, res) => {
    const { username } = req.params;
    const { status, current_server, is_online, last_activity, details } = req.body;
    
    db.run(`UPDATE bots SET 
        status = ?, 
        current_server = ?, 
        is_online = ?, 
        last_activity = ? 
        WHERE username = ?`, 
        [status, current_server, is_online, last_activity, username], function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            
            if (this.changes === 0) {
                // Если бот не найден, создаем его
                db.run(`INSERT INTO bots (username, status, current_server, is_online, last_activity) 
                        VALUES (?, ?, ?, ?, ?)`, 
                    [username, status, current_server, is_online, last_activity], function(err) {
                        if (err) {
                            return res.status(500).json({ error: err.message });
                        }
                        res.json({ success: true, message: 'Статус бота обновлен' });
                    });
            } else {
                res.json({ success: true, message: 'Статус бота обновлен' });
            }
        });
});

// Получить все заказы (для админки)
app.get('/api/admin/orders', (req, res) => {
    db.all('SELECT * FROM orders ORDER BY created_at DESC', (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true, orders: rows });
    });
});

// Получить статистику ботов
app.get('/api/admin/bots', (req, res) => {
    db.all('SELECT * FROM bots ORDER BY total_orders DESC', (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true, bots: rows });
    });
});

// Discord webhook для уведомлений
app.post('/api/discord/notify', (req, res) => {
    const { message, webhook_url } = req.body;
    
    if (!message || !webhook_url) {
        return res.status(400).json({ error: 'Сообщение и webhook обязательны' });
    }
    
    const embed = {
        title: "GAG Pet Trading",
        description: message,
        color: 0x00ff00,
        timestamp: new Date().toISOString()
    };
    
    axios.post(webhook_url, {
        embeds: [embed]
    }).then(() => {
        res.json({ success: true, message: 'Уведомление отправлено' });
    }).catch(err => {
        res.status(500).json({ error: 'Ошибка отправки уведомления' });
    });
});

// Проверка здоровья сервера
app.get('/api/health', (req, res) => {
    res.json({ 
        success: true, 
        status: 'OK', 
        timestamp: new Date().toISOString() 
    });
});

// Запуск сервера
app.listen(PORT, () => {
    console.log(`🚀 Сервер запущен на порту ${PORT}`);
    console.log(`📊 API доступен по адресу: http://localhost:${PORT}/api`);
    console.log(`🌐 Frontend будет доступен по адресу: http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Закрытие сервера...');
    db.close(() => {
        console.log('✅ База данных закрыта');
        process.exit(0);
    });
}); 