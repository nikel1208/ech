import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, onSnapshot, doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Global variables for Firebase configuration
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Dummy data for user accounts (replace with real Firebase data)
const dummyUsers = {
    '12345': {
        name: 'Budi Santoso',
        password: 'password123',
        balance: 250000,
        transactions: [
            { date: '23 Sep 2025', description: 'Pembelian Buku', amount: -50000 },
            { date: '20 Sep 2025', description: 'Setoran Tabungan', amount: 100000 },
            { date: '18 Sep 2025', description: 'Pembelian Kantin', amount: -15000 },
        ]
    },
    '67890': {
        name: 'Siti Aminah',
        password: 'siti123',
        balance: 150000,
        transactions: [
            { date: '24 Sep 2025', description: 'Pembelian Kantin', amount: -10000 },
            { date: '21 Sep 2025', description: 'Setoran Tabungan', amount: 50000 },
            { date: '19 Sep 2025', description: 'Pembelian Alat Tulis', amount: -20000 },
        ]
    }
};

// UI elements
const userLoginBtn = document.getElementById('user-login-btn');
const userLogoutBtn = document.getElementById('user-logout-btn');
const userLoginContainer = document.getElementById('user-login-container');
const closeUserLoginBtn = document.getElementById('close-user-login');
const userLoginForm = document.getElementById('user-login-form');
const bankMiniContent = document.getElementById('bank-mini-content');

const saldoUser = document.getElementById('saldo-user');
const nisUser = document.getElementById('nis-user');
const namaUser = document.getElementById('nama-user');
const transactionsList = document.getElementById('transactions-list');

const customModal = document.getElementById('custom-modal');
const modalTitle = document.getElementById('modal-title');
const modalMessage = document.getElementById('modal-message');
const modalOkButton = document.getElementById('modal-ok-button');

// Function to show the custom modal
function showModal(title, message) {
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    customModal.classList.remove('hidden');
}

modalOkButton.addEventListener('click', () => {
    customModal.classList.add('hidden');
});

// Function to render user data
function renderUserData(user) {
    nisUser.textContent = user.nis;
    namaUser.textContent = user.name;
    saldoUser.textContent = `Rp ${user.balance.toLocaleString('id-ID')}`;
    
    transactionsList.innerHTML = '';
    if (user.transactions.length > 0) {
        user.transactions.forEach(tx => {
            const amountClass = tx.amount > 0 ? 'text-green-400' : 'text-red-400';
            const transactionItem = `
                <div class="flex justify-between items-center bg-gray-700 rounded-xl p-4">
                    <div>
                        <p class="font-bold">${tx.description}</p>
                        <p class="text-sm text-gray-400">${tx.date}</p>
                    </div>
                    <span class="${amountClass} font-bold">${tx.amount > 0 ? '+' : '-'} Rp ${Math.abs(tx.amount).toLocaleString('id-ID')}</span>
                </div>
            `;
            transactionsList.innerHTML += transactionItem;
        });
    } else {
        transactionsList.innerHTML = '<p class="text-center text-gray-400">Tidak ada riwayat transaksi.</p>';
    }
}

// Show/Hide UI elements
const showLogin = () => {
    userLoginContainer.classList.remove('hidden');
    bankMiniContent.classList.add('hidden');
    userLoginBtn.classList.remove('hidden');
    userLogoutBtn.classList.add('hidden');
};

const showBankMini = () => {
    userLoginContainer.classList.add('hidden');
    bankMiniContent.classList.remove('hidden');
    userLoginBtn.classList.add('hidden');
    userLogoutBtn.classList.remove('hidden');
};

// Event Listeners
userLoginBtn.addEventListener('click', showLogin);
closeUserLoginBtn.addEventListener('click', () => {
    userLoginContainer.classList.add('hidden');
});

userLogoutBtn.addEventListener('click', () => {
    showLogin();
    showModal('Logout Berhasil', 'Anda telah berhasil keluar dari akun.');
});

userLoginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nis = document.getElementById('student-nis').value;
    const password = document.getElementById('student-password').value;

    const user = dummyUsers[nis];

    if (user && user.password === password) {
        // Successful login
        const loggedInUser = {
            nis: nis,
            name: user.name,
            balance: user.balance,
            transactions: user.transactions
        };
        renderUserData(loggedInUser);
        showBankMini();
        showModal('Login Berhasil', `Selamat datang kembali, ${loggedInUser.name}!`);
    } else {
        // Failed login
        showModal('Login Gagal', 'NIS atau kata sandi salah. Silakan coba lagi.');
    }
});