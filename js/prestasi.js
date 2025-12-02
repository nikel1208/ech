document.addEventListener('DOMContentLoaded', () => {
    const addAchievementBtn = document.getElementById('add-achievement-btn');
    const achievementModal = document.getElementById('achievement-modal');
    const cancelBtn = document.getElementById('cancel-btn');
    const achievementForm = document.getElementById('achievement-form');
    const modalTitle = document.getElementById('modal-title');
    const achievementIdInput = document.getElementById('achievement-id');
    const achievementsGrid = document.getElementById('achievements-grid');

    const openModal = (mode = 'add', data = {}) => {
        achievementForm.reset();
        if (mode === 'edit') {
            modalTitle.textContent = 'Edit Prestasi';
            achievementIdInput.value = data.id;
            document.getElementById('achievement_name').value = data.achievement_name;
            document.getElementById('description').value = data.description;
            document.getElementById('image_url').value = data.image_url;
        } else {
            modalTitle.textContent = 'Tambah Prestasi';
            achievementIdInput.value = '';
        }
        achievementModal.classList.remove('hidden');
    };

    const closeModal = () => {
        achievementModal.classList.add('hidden');
    };

    if (addAchievementBtn) {
        addAchievementBtn.addEventListener('click', () => openModal('add'));
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', closeModal);
    }

    achievementsGrid.addEventListener('click', (e) => {
        if (e.target.classList.contains('edit-btn')) {
            const button = e.target;
            const data = {
                id: button.dataset.id,
                achievement_name: button.dataset.achievement_name,
                description: button.dataset.description,
                image_url: button.dataset.image_url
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
                    fetch(`/api/prestasi/${id}`, { method: 'DELETE' })
                        .then(res => res.json())
                        .then(data => {
                            if (data.status === 'success') {
                                Swal.fire(
                                    'Dihapus!',
                                    data.message,
                                    'success'
                                );
                                document.querySelector(`.achievement-card[data-id='${id}']`).remove();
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

    if (achievementForm) {
        achievementForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const id = achievementIdInput.value;
            const formData = new FormData(achievementForm);
            const data = Object.fromEntries(formData.entries());

            const url = id ? `/api/prestasi/${id}` : '/api/prestasi';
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
