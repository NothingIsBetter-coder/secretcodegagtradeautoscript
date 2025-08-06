// Глобальные переменные
let pets = [];
let cart = [];
let currentOrder = null;

// API URL
const API_URL = window.location.origin + '/api';

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    loadPets();
    setupNavigation();
    setupFormHandlers();
});

// Загрузка питомцев с сервера
async function loadPets() {
    try {
        const response = await fetch(`${API_URL}/pets`);
        const data = await response.json();
        
        if (data.success) {
            pets = data.pets;
            renderPets();
        } else {
            showError('Ошибка загрузки питомцев');
        }
    } catch (error) {
        console.error('Error loading pets:', error);
        showError('Ошибка подключения к серверу');
    }
}

// Отображение питомцев на странице
function renderPets() {
    const petsGrid = document.getElementById('petsGrid');
    petsGrid.innerHTML = '';

    pets.forEach(pet => {
        const petCard = document.createElement('div');
        petCard.className = 'pet-card';
        petCard.innerHTML = `
            <div class="pet-image">
                <i class="fas fa-paw"></i>
            </div>
            <div class="pet-name">${pet.name}</div>
            <div class="pet-price">${pet.price === 0 ? 'БЕСПЛАТНО' : pet.price + ' ₽'}</div>
            <div class="pet-controls">
                <div class="quantity-control">
                    <button class="quantity-btn" onclick="decreaseQuantity('${pet.name}')">-</button>
                    <span class="quantity-display" id="quantity-${pet.name.replace(/\s+/g, '-')}">0</span>
                    <button class="quantity-btn" onclick="increaseQuantity('${pet.name}')">+</button>
                </div>
                <button class="btn btn-primary" onclick="addToCart('${pet.name}')">
                    <i class="fas fa-cart-plus"></i>
                    Добавить
                </button>
            </div>
        `;
        petsGrid.appendChild(petCard);
    });
}

// Увеличение количества питомца
function increaseQuantity(petName) {
    const quantityElement = document.getElementById(`quantity-${petName.replace(/\s+/g, '-')}`);
    let quantity = parseInt(quantityElement.textContent) || 0;
    quantity++;
    quantityElement.textContent = quantity;
}

// Уменьшение количества питомца
function decreaseQuantity(petName) {
    const quantityElement = document.getElementById(`quantity-${petName.replace(/\s+/g, '-')}`);
    let quantity = parseInt(quantityElement.textContent) || 0;
    if (quantity > 0) {
        quantity--;
        quantityElement.textContent = quantity;
    }
}

// Добавление питомца в корзину
function addToCart(petName) {
    const quantityElement = document.getElementById(`quantity-${petName.replace(/\s+/g, '-')}`);
    const quantity = parseInt(quantityElement.textContent) || 0;
    
    if (quantity <= 0) {
        showError('Выберите количество питомцев');
        return;
    }

    const pet = pets.find(p => p.name === petName);
    if (!pet) return;

    // Проверяем, есть ли уже этот питомец в корзине
    const existingItem = cart.find(item => item.name === petName);
    
    if (existingItem) {
        existingItem.quantity += quantity;
    } else {
        cart.push({
            name: petName,
            price: pet.price,
            quantity: quantity
        });
    }

    // Сбрасываем счетчик
    quantityElement.textContent = '0';
    
    updateCart();
    showSuccess(`${petName} добавлен в корзину (${quantity} шт.)`);
}

// Обновление корзины
function updateCart() {
    const cartItems = document.getElementById('cartItems');
    const totalPrice = document.getElementById('totalPrice');
    const orderBtn = document.getElementById('orderBtn');
    
    cartItems.innerHTML = '';
    
    if (cart.length === 0) {
        cartItems.innerHTML = '<p style="text-align: center; color: #666;">Корзина пуста</p>';
        totalPrice.textContent = '0 ₽';
        orderBtn.disabled = true;
        return;
    }
    
    let total = 0;
    
    cart.forEach(item => {
        const itemTotal = item.price * item.quantity;
        total += itemTotal;
        
        const cartItem = document.createElement('div');
        cartItem.className = 'cart-item';
        cartItem.innerHTML = `
            <div class="cart-item-info">
                <span class="cart-item-name">${item.name}</span>
                <span class="cart-item-quantity">x${item.quantity}</span>
            </div>
            <div class="cart-item-price">${itemTotal === 0 ? 'БЕСПЛАТНО' : itemTotal + ' ₽'}</div>
        `;
        cartItems.appendChild(cartItem);
    });
    
    totalPrice.textContent = total === 0 ? 'БЕСПЛАТНО' : `${total} ₽`;
    orderBtn.disabled = false;
}

// Очистка корзины
function clearCart() {
    cart = [];
    updateCart();
    showSuccess('Корзина очищена');
}

// Открытие модального окна заказа
function openOrderModal() {
    if (cart.length === 0) {
        showError('Корзина пуста');
        return;
    }
    
    const orderSummary = document.getElementById('orderSummary');
    orderSummary.innerHTML = '';
    
    let total = 0;
    cart.forEach(item => {
        const itemTotal = item.price * item.quantity;
        total += itemTotal;
        
        const summaryItem = document.createElement('div');
        summaryItem.className = 'order-summary-item';
        summaryItem.innerHTML = `
            <span>${item.name} x${item.quantity}</span>
            <span>${itemTotal === 0 ? 'БЕСПЛАТНО' : itemTotal + ' ₽'}</span>
        `;
        orderSummary.appendChild(summaryItem);
    });
    
    // Добавляем итоговую строку
    const totalItem = document.createElement('div');
    totalItem.className = 'order-summary-item';
    totalItem.innerHTML = `
        <span>Итого</span>
        <span>${total === 0 ? 'БЕСПЛАТНО' : total + ' ₽'}</span>
    `;
    orderSummary.appendChild(totalItem);
    
    document.getElementById('orderModal').style.display = 'block';
}

// Закрытие модального окна заказа
function closeOrderModal() {
    document.getElementById('orderModal').style.display = 'none';
}

// Открытие модального окна успеха
function openSuccessModal(orderData) {
    document.getElementById('orderId').textContent = orderData.order_id;
    document.getElementById('botUsername').textContent = orderData.bot_username;
    document.getElementById('botProfileLink').href = `https://www.roblox.com/users/${orderData.bot_username}/profile`;
    
    document.getElementById('successModal').style.display = 'block';
}

// Закрытие модального окна успеха
function closeSuccessModal() {
    document.getElementById('successModal').style.display = 'none';
    // Очищаем корзину после успешного заказа
    cart = [];
    updateCart();
}

// Показ загрузки
function showLoading() {
    document.getElementById('loadingOverlay').style.display = 'block';
}

// Скрытие загрузки
function hideLoading() {
    document.getElementById('loadingOverlay').style.display = 'none';
}

// Показ успешного сообщения
function showSuccess(message) {
    // Создаем временное уведомление
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #28a745;
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        z-index: 10000;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}

// Показ ошибки
function showError(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #dc3545;
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        z-index: 10000;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}

// Настройка навигации
function setupNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('section');
    
    // Плавная прокрутка
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);
            const targetSection = document.getElementById(targetId);
            
            if (targetSection) {
                targetSection.scrollIntoView({
                    behavior: 'smooth'
                });
            }
            
            // Обновляем активную ссылку
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
        });
    });
    
    // Обновление активной ссылки при прокрутке
    window.addEventListener('scroll', () => {
        let current = '';
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.clientHeight;
            if (pageYOffset >= sectionTop - 200) {
                current = section.getAttribute('id');
            }
        });
        
        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${current}`) {
                link.classList.add('active');
            }
        });
    });
}

// Настройка обработчиков форм
function setupFormHandlers() {
    const orderForm = document.getElementById('orderForm');
    
    orderForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const username = document.getElementById('username').value.trim();
        const agreeTerms = document.getElementById('agreeTerms').checked;
        
        if (!username) {
            showError('Введите ваш никнейм');
            return;
        }
        
        if (!agreeTerms) {
            showError('Необходимо согласиться с условиями использования');
            return;
        }
        
        if (cart.length === 0) {
            showError('Корзина пуста');
            return;
        }
        
        // Создаем данные заказа
        const orderData = {
            username: username,
            pets: cart.map(item => ({
                name: item.name,
                quantity: item.quantity
            })),
            quantity: cart.reduce((sum, item) => sum + item.quantity, 0),
            total_price: cart.reduce((sum, item) => sum + (item.price * item.quantity), 0)
        };
        
        try {
            showLoading();
            
            const response = await fetch(`${API_URL}/orders`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(orderData)
            });
            
            const result = await response.json();
            
            hideLoading();
            
            if (result.success) {
                closeOrderModal();
                openSuccessModal(result);
                showSuccess('Заказ успешно создан!');
            } else {
                showError(result.error || 'Ошибка создания заказа');
            }
        } catch (error) {
            hideLoading();
            console.error('Error creating order:', error);
            showError('Ошибка подключения к серверу');
        }
    });
}

// Закрытие модальных окон при клике вне их
window.addEventListener('click', (e) => {
    const orderModal = document.getElementById('orderModal');
    const successModal = document.getElementById('successModal');
    
    if (e.target === orderModal) {
        closeOrderModal();
    }
    
    if (e.target === successModal) {
        closeSuccessModal();
    }
});

// Добавляем CSS анимации для уведомлений
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style); 