#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Flask сервер для GAG Pet Trading Platform
"""

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_socketio import SocketIO, emit
import sqlite3
import uuid
import os
import json
from datetime import datetime
import threading
import time

# Инициализация Flask приложения
app = Flask(__name__, static_folder='public')
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*")

# Конфигурация
DATABASE_PATH = './database/orders.db'
PORT = int(os.environ.get('PORT', 3001))

def init_db():
    """Инициализация базы данных"""
    # Создаем папку database если её нет
    os.makedirs('./database', exist_ok=True)
    
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    
    # Таблица заказов
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS orders (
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
        )
    ''')
    
    # Таблица питомцев
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS pets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            price REAL NOT NULL,
            available INTEGER DEFAULT 1,
            image_url TEXT
        )
    ''')
    
    # Таблица ботов
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            status TEXT DEFAULT 'available',
            last_used DATETIME,
            total_orders INTEGER DEFAULT 0
        )
    ''')
    
    # Добавляем тестовые данные питомцев
    pets = [
        {'name': 'Corrupted Kitsune', 'price': 0, 'image_url': '/images/corrupted-kitsune.png'},
        {'name': 'Kitsune', 'price': 0, 'image_url': '/images/kitsune.png'},
        {'name': 'Spinosaurus', 'price': 0, 'image_url': '/images/spinosaurus.png'},
        {'name': 'T-Rex', 'price': 0, 'image_url': '/images/t-rex.png'},
        {'name': 'Disco Bee', 'price': 0, 'image_url': '/images/disco-bee.png'},
        {'name': 'Butterfly', 'price': 0, 'image_url': '/images/butterfly.png'},
        {'name': 'Mimic Octopus', 'price': 0, 'image_url': '/images/mimic-octopus.png'},
        {'name': 'Queen Bee', 'price': 0, 'image_url': '/images/queen-bee.png'},
        {'name': 'Fennec Fox', 'price': 0, 'image_url': '/images/fennec-fox.png'},
        {'name': 'Dragonfly', 'price': 0, 'image_url': '/images/dragonfly.png'},
        {'name': 'Raccoon', 'price': 0, 'image_url': '/images/raccoon.png'},
        {'name': 'Red Fox', 'price': 0, 'image_url': '/images/red-fox.png'},
        {'name': 'French Fry Ferret', 'price': 0, 'image_url': '/images/french-fry-ferret.png'}
    ]
    
    for pet in pets:
        cursor.execute('''
            INSERT OR IGNORE INTO pets (name, price, image_url) 
            VALUES (?, ?, ?)
        ''', (pet['name'], pet['price'], pet['image_url']))
    
    # Добавляем тестовых ботов
    bots = [
        {'username': 'GAG_Bot_1'},
        {'username': 'GAG_Bot_2'},
        {'username': 'GAG_Bot_3'}
    ]
    
    for bot in bots:
        cursor.execute('''
            INSERT OR IGNORE INTO bots (username) 
            VALUES (?)
        ''', (bot['username'],))
    
    conn.commit()
    conn.close()

def get_db():
    """Получение соединения с базой данных"""
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# API Routes

@app.route('/api/health', methods=['GET'])
def health_check():
    """Проверка здоровья сервера"""
    return jsonify({
        'success': True,
        'message': 'Сервер работает',
        'timestamp': datetime.now().isoformat()
    })

@app.route('/api/pets', methods=['GET'])
def get_pets():
    """Получить всех питомцев"""
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('SELECT * FROM pets WHERE available = 1')
        pets = [dict(row) for row in cursor.fetchall()]
        return jsonify({'success': True, 'pets': pets})
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/orders', methods=['POST'])
def create_order():
    """Создать новый заказ"""
    data = request.get_json()
    username = data.get('username')
    pets = data.get('pets')
    quantity = data.get('quantity')
    total_price = data.get('total_price')
    
    if not all([username, pets, quantity, total_price]):
        return jsonify({'error': 'Все поля обязательны'}), 400
    
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        # Найти доступного бота
        cursor.execute('''
            SELECT * FROM bots 
            WHERE status = 'available' 
            ORDER BY last_used ASC 
            LIMIT 1
        ''')
        bot = cursor.fetchone()
        
        if not bot:
            return jsonify({'error': 'Нет доступных ботов'}), 503
        
        order_id = str(uuid.uuid4())
        pets_json = json.dumps(pets)
        
        # Создать заказ
        cursor.execute('''
            INSERT INTO orders (id, username, pets, quantity, total_price, bot_username) 
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (order_id, username, pets_json, quantity, total_price, bot['username']))
        
        # Обновить статус бота
        cursor.execute('''
            UPDATE bots 
            SET status = 'busy', last_used = CURRENT_TIMESTAMP 
            WHERE username = ?
        ''', (bot['username'],))
        
        conn.commit()
        
        return jsonify({
            'success': True,
            'order_id': order_id,
            'bot_username': bot['username'],
            'message': 'Заказ создан успешно'
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/orders/<order_id>', methods=['GET'])
def get_order(order_id):
    """Получить статус заказа"""
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('SELECT * FROM orders WHERE id = ?', (order_id,))
        order = cursor.fetchone()
        
        if not order:
            return jsonify({'error': 'Заказ не найден'}), 404
        
        return jsonify({'success': True, 'order': dict(order)})
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/orders/<order_id>/status', methods=['PUT'])
def update_order_status(order_id):
    """Обновить статус заказа"""
    data = request.get_json()
    status = data.get('status')
    
    if not status:
        return jsonify({'error': 'Статус обязателен'}), 400
    
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('''
            UPDATE orders 
            SET status = ?, completed_at = CURRENT_TIMESTAMP 
            WHERE id = ?
        ''', (status, order_id))
        
        if cursor.rowcount == 0:
            return jsonify({'error': 'Заказ не найден'}), 404
        
        # Если заказ завершен, освободить бота
        if status == 'completed':
            cursor.execute('SELECT bot_username FROM orders WHERE id = ?', (order_id,))
            order = cursor.fetchone()
            if order and order['bot_username']:
                cursor.execute('''
                    UPDATE bots 
                    SET status = 'available', total_orders = total_orders + 1 
                    WHERE username = ?
                ''', (order['bot_username'],))
        
        conn.commit()
        return jsonify({'success': True, 'message': 'Статус обновлен'})
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/bots/<username>/status', methods=['PUT'])
def update_bot_status(username):
    """Обновить статус бота"""
    data = request.get_json()
    status = data.get('status')
    current_server = data.get('current_server')
    is_online = data.get('is_online')
    last_activity = data.get('last_activity')
    
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('''
            UPDATE bots 
            SET status = ?, current_server = ?, is_online = ?, last_activity = ? 
            WHERE username = ?
        ''', (status, current_server, is_online, last_activity, username))
        
        if cursor.rowcount == 0:
            # Если бот не найден, создаем его
            cursor.execute('''
                INSERT INTO bots (username, status, current_server, is_online, last_activity) 
                VALUES (?, ?, ?, ?, ?)
            ''', (username, status, current_server, is_online, last_activity))
        
        conn.commit()
        return jsonify({'success': True, 'message': 'Статус бота обновлен'})
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/admin/orders', methods=['GET'])
def get_all_orders():
    """Получить все заказы (для админки)"""
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('SELECT * FROM orders ORDER BY created_at DESC')
        orders = [dict(row) for row in cursor.fetchall()]
        return jsonify({'success': True, 'orders': orders})
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/admin/bots', methods=['GET'])
def get_all_bots():
    """Получить статистику ботов"""
    conn = get_db()
    cursor = conn.cursor()
    
    try:
        cursor.execute('SELECT * FROM bots ORDER BY total_orders DESC')
        bots = [dict(row) for row in cursor.fetchall()]
        return jsonify({'success': True, 'bots': bots})
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# Обработчик 404 ошибок для SPA
@app.errorhandler(404)
def not_found(error):
    # Проверяем, является ли это API запросом
    if request.path.startswith('/api/'):
        return jsonify({'error': 'API endpoint not found'}), 404
    
    # Для всех остальных запросов возвращаем index.html (SPA)
    try:
        return app.send_static_file('index.html')
    except:
        return jsonify({'error': 'Page not found'}), 404

# Общий маршрут для SPA (должен быть последним)
@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve_spa(path):
    # API запросы обрабатываются отдельно
    if path.startswith('api/'):
        return jsonify({'error': 'API endpoint not found'}), 404
    
    # Статические файлы обрабатываются отдельно
    if path.startswith('static/') or path.startswith('uploads/'):
        return jsonify({'error': 'File not found'}), 404
    
    # Для всех остальных путей возвращаем index.html
    try:
        return app.send_static_file('index.html')
    except:
        return jsonify({'error': 'Page not found'}), 404

# Новый обработчик для статики
@app.route('/<path:filename>')
def serve_static(filename):
    static_folder = app.static_folder or 'public'
    file_path = os.path.join(static_folder, filename)
    if os.path.exists(file_path):
        return send_from_directory(static_folder, filename)
    return app.send_static_file('index.html')

if __name__ == '__main__':
    # Инициализация базы данных
    init_db()
    
    print(f"🚀 Сервер запущен на порту {PORT}")
    print(f"📊 API доступен по адресу: http://localhost:{PORT}/api")
    print(f"🌐 Frontend будет доступен по адресу: http://localhost:{PORT}")
    
    # Запуск Flask-сервера с WebSocket поддержкой
    socketio.run(app, host='0.0.0.0', port=PORT, debug=False, allow_unsafe_werkzeug=True) 