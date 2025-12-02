import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const auth = getAuth(app);
const db = getFirestore(app);

// Fungsi untuk memeriksa peran pengguna
const checkUserRole = async (user) => {
    if (!user) {
        // Pengguna tidak login
        return null;
    }
    const userDocRef = doc(db, 'users', user.uid);
    const userDoc = await getDoc(userDocRef);
    if (userDoc.exists()) {
        return userDoc.data().role;
    }
    return null; // Peran tidak ditemukan
};

// Panggil saat login
auth.onAuthStateChanged(async (user) => {
    if (user) {
        const role = await checkUserRole(user);
        if (role === 'admin') {
            // Tampilkan dashboard admin
            showAdminUI();
            setupAdminListeners(); // Panggil fungsi untuk CRUD
        } else {
            // Tampilkan UI pengguna biasa
            showMainUI();
        }
    } else {
        // Tampilkan halaman login
        showLoginForm();
    }
});

import { addDoc, collection } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Fungsi untuk menambahkan produk baru
async function addProduct(name, price, store, imageUrl) {
    try {
        await addDoc(collection(db, 'products'), {
            name,
            price,
            store,
            imageUrl,
            createdAt: new Date()
        });
        console.log("Produk berhasil ditambahkan!");
    } catch (error) {
        console.error("Error adding document: ", error);
    }
};

import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Fungsi untuk menampilkan daftar prestasi di dashboard admin
function setupAchievementsListener() {
    onSnapshot(collection(db, 'achievements'), (snapshot) => {
        const achievementsList = document.getElementById('achievements-list');
        achievementsList.innerHTML = ''; // Kosongkan daftar
        snapshot.forEach((doc) => {
            const data = doc.data();
            const id = doc.id;
            // Tampilkan data dalam format card atau list
            // Tambahkan tombol untuk Edit dan Delete dengan atribut data-id
            const listItem = `
                <div class="flex justify-between items-center p-4 bg-gray-700 rounded-lg mb-2">
                    <span>${data.title}</span>
                    <div>
                        <button class="edit-btn" data-id="${id}">Edit</button>
                        <button class="delete-btn" data-id="${id}">Hapus</button>
                    </div>
                </div>
            `;
            achievementsList.innerHTML += listItem;
        });
    });
};

import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Fungsi untuk memperbarui produk
async function updateProduct(productId, newData) {
    const productDocRef = doc(db, 'products', productId);
    try {
        await updateDoc(productDocRef, newData);
        console.log("Produk berhasil diperbarui!");
    } catch (error) {
        console.error("Error updating document: ", error);
    }
};

import { doc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Fungsi untuk menghapus berita
async function deleteNews(newsId) {
    const newsDocRef = doc(db, 'news', newsId);
    try {
        await deleteDoc(newsDocRef);
        console.log("Berita berhasil dihapus!");
    } catch (error) {
        console.error("Error deleting document: ", error);
    }
}