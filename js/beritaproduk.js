document.addEventListener('DOMContentLoaded', () => {
    const addNewsBtn = document.getElementById('add-news-btn');
    const newsModal = document.getElementById('news-modal');
    const cancelBtn = document.getElementById('cancel-btn');
    const newsForm = document.getElementById('news-form');
    const modalTitle = document.getElementById('modal-title');
    const newsIdInput = document.getElementById('news-id');
    const newsGrid = document.getElementById('news-grid');

    const openModal = (mode = 'add', data = {}) => {
        newsForm.reset();
        if (mode === 'edit') {
            modalTitle.textContent = 'Edit Berita';
            newsIdInput.value = data.id;
            document.getElementById('title').value = data.title;
            document.getElementById('content').value = data.content;
            document.getElementById('image_url').value = data.image_url;
            document.getElementById('title_color').value = data.title_color || '#ffffff'; // Default to white if no color
        } else {
            modalTitle.textContent = 'Tambah Berita';
            newsIdInput.value = '';
        }
        newsModal.classList.remove('hidden');
    };

    const closeModal = () => {
        newsModal.classList.add('hidden');
    };

    if (addNewsBtn) {
        addNewsBtn.addEventListener('click', () => openModal('add'));
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', closeModal);
    }

    newsGrid.addEventListener('click', (e) => {
        if (e.target.classList.contains('edit-btn')) {
            const button = e.target;
            const data = {
                id: button.dataset.id,
                title: button.dataset.title,
                content: button.dataset.content,
                image_url: button.dataset.image_url,
                title_color: button.dataset.title_color
            };
            openModal('edit', data);
        }

        if (e.target.classList.contains('delete-btn')) {
            const button = e.target;
            const id = button.dataset.id;
            Swal.fire({
                title: 'Apakah Anda yakin?',
                text: "Anda tidak akan dapat mengembalikan ini!",
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#3085d6',
                cancelButtonColor: '#d33',
                confirmButtonText: 'Ya, hapus!'
            }).then((result) => {
                if (result.isConfirmed) {
                    fetch(`/api/news/${id}`, { method: 'DELETE' })
                        .then(res => res.json())
                        .then(data => {
                            if (data.status === 'success') {
                                Swal.fire(
                                    'Dihapus!',
                                    data.message,
                                    'success'
                                );
                                document.querySelector(`.news-card[data-id='${id}']`).remove();
                            } else {
                                Swal.fire(
                                    'Error!',
                                    data.message,
                                    'error'
                                );
                            }
                        })
                        .catch(err => console.error('Fetch error:', err));
                }
            });
        }
    });

    if (newsForm) {
        newsForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const id = newsIdInput.value;
            const formData = new FormData(newsForm);
            const data = Object.fromEntries(formData.entries());

            const url = id ? `/api/news/${id}` : '/api/news';
            const method = id ? 'PUT' : 'POST';

            fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            })
            .then(res => res.json())
            .then(result => {
                if (result.status === 'success') {
                    Swal.fire(
                        'Sukses!',
                        result.message,
                        'success'
                    ).then(() => {
                        closeModal();
                        window.location.reload();
                    });
                } else {
                    Swal.fire(
                        'Error!',
                        result.message,
                        'error'
                    );
                }
            })
            .catch(err => console.error('Fetch error:', err));
        });
    }
});
