
        import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
        import { getAuth, signInWithCustomToken, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
        import { getFirestore, collection, addDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
        import { setLogLevel } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

        // Set Firebase debug log level
        setLogLevel('debug');

        // Global variables for Firebase configuration
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
        const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

        // Initialize Firebase
        const app = initializeApp(firebaseConfig);
        const auth = getAuth(app);
        const db = getFirestore(app);

        // UI elements
        const showAdminLink = document.getElementById('show-admin-link');
        const closeAdminForm = document.getElementById('close-admin-form');
        const appContainer = document.getElementById('app-container');
        const adminFormContainer = document.getElementById('admin-form-container');
        const adminDashboard = document.getElementById('admin-dashboard-container');
        const productsContainer = document.getElementById('products-container');
        const loadingMessage = document.getElementById('loading-message');
        const addProductForm = document.getElementById('add-product-form');
        const logoutButton = document.getElementById('logout-button');
        const userIdElement = document.getElementById('user-id');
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

        // Toggle UI
        const showMainUI = () => {
            adminDashboard.classList.add('hidden');
            adminFormContainer.classList.add('hidden');
            appContainer.classList.remove('hidden');
        };

        const showAdminUI = () => {
            appContainer.classList.add('hidden');
            adminFormContainer.classList.add('hidden');
            adminDashboard.classList.remove('hidden');
        };

        const showLoginForm = () => {
            appContainer.classList.add('hidden');
            adminFormContainer.classList.remove('hidden');
            adminDashboard.classList.add('hidden');
        };
        
        // Handle login/logout
        showAdminLink.addEventListener('click', showLoginForm);
        closeAdminForm.addEventListener('click', showMainUI);
        logoutButton.addEventListener('click', showLoginForm);

        // Firebase Auth and Firestore Logic
        const initFirebase = async () => {
            try {
                if (initialAuthToken) {
                    await signInWithCustomToken(auth, initialAuthToken);
                } else {
                    await signInAnonymously(auth);
                }
                console.log("Firebase initialized and user authenticated.");
            } catch (error) {
                console.error("Authentication Error:", error);
                showModal("Error Autentikasi", "Gagal melakukan login. Silakan coba lagi.");
            }
        };

        const setupRealtimeListener = () => {
            const productsCollection = collection(db, `artifacts/${appId}/public/data/products`);
            onSnapshot(productsCollection, (snapshot) => {
                loadingMessage.classList.add('hidden');
                productsContainer.innerHTML = '';
                if (snapshot.empty) {
                    productsContainer.innerHTML = '<p class="text-center col-span-full text-gray-400">Tidak ada produk saat ini.</p>';
                    return;
                }
                snapshot.forEach((doc) => {
                    const product = doc.data();
                    const productCard = `
                        <div class="bg-gray-800 rounded-xl shadow-lg overflow-hidden transition-transform transform hover:scale-105">
                            <img src="${product.imageUrl}" alt="${product.name}" class="w-full h-40 object-cover">
                            <div class="p-4">
                                <h3 class="font-bold text-lg mb-1">${product.name}</h3>
                                <p class="text-gray-400 text-sm">${product.store}</p>
                                <div class="flex items-center justify-between mt-2">
                                    <span class="text-xl font-bold text-green-400">Rp ${product.price.toLocaleString('id-ID')}</span>
                                    <button class="bg-green-600 text-white rounded-full px-4 py-1 text-sm hover:bg-green-700 transition-colors">
                                        Beli
                                    </button>
                                </div>
                            </div>
                        </div>
                    `;
                    productsContainer.innerHTML += productCard;
                });
            }, (error) => {
                console.error("Firestore Error:", error);
                loadingMessage.textContent = 'Gagal memuat produk. Silakan coba lagi.';
            });
        };

        addProductForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('product-name').value;
            const store = document.getElementById('product-store').value;
            const price = parseInt(document.getElementById('product-price').value);

            if (!name || !store || isNaN(price)) {
                showModal("Input Tidak Valid", "Mohon isi semua kolom dengan benar.");
                return;
            }

            try {
                const productsCollection = collection(db, `artifacts/${appId}/public/data/products`);
                await addDoc(productsCollection, {
                    name,
                    store,
                    price,
                    imageUrl: `https://placehold.co/600x400/2d3748/ffffff?text=${encodeURIComponent(name.split(' ')[0])}`,
                    createdAt: new Date()
                });
                showModal("Sukses", "Produk berhasil diunggah!");
                addProductForm.reset();
            } catch (error) {
                console.error("Error adding document: ", error);
                showModal("Gagal Mengunggah", "Terjadi kesalahan saat mengunggah produk. Silakan coba lagi.");
            }
        });

        // Trigger a fake login to show admin dashboard
        document.getElementById('admin-form-container').addEventListener('submit', (e) => {
            e.preventDefault();
            showAdminUI();
            const userId = auth.currentUser?.uid || 'guest_user';
            userIdElement.textContent = `ID Admin: ${userId}`;
        });

        // Initialize the app on page load
        initFirebase();