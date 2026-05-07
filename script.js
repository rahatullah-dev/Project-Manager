document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const form = document.querySelector('.product-form');
    const nameInput = document.getElementById('product-name');
    const descInput = document.getElementById('product-description');
    const fileInput = document.getElementById('product-image');
    const productGrid = document.querySelector('.product-grid');
    const searchInput = document.querySelector('.search-input');
    const clearFormBtn = document.querySelectorAll('.form-actions .action-btn')[1];
    const exportBtn = document.querySelectorAll('.form-actions .action-btn')[0];
    const fileUploadArea = document.querySelector('.file-upload');
    const browseBtn = document.querySelector('.browse-button');
    const submitBtn = document.querySelector('.add-product-button');
    const formTitle = document.querySelector('.form-title');
    const formIcon = document.querySelector('.form-icon');

    // Modal DOM Elements
    const modalOverlay = document.getElementById('edit-modal');
    const modalForm = document.getElementById('modal-form');
    const modalNameInput = document.getElementById('modal-product-name');
    const modalDescInput = document.getElementById('modal-product-description');
    const modalFileInput = document.getElementById('modal-product-image');
    const modalFileUploadArea = document.getElementById('modal-file-upload');
    const modalBrowseBtn = document.getElementById('modal-browse-button');
    const modalSubmitBtn = document.getElementById('modal-submit-btn');
    const modalCloseBtn = document.getElementById('modal-close');

    // Firestore references (from firebase-config.js)
    const productsRef = db.collection('products');

    // State
    let products = [];
    let uploadedFile = null;
    let uploadedImagePreview = null;
    let isSubmitting = false;
    let unsubscribe = null;

    // Modal State
    let modalEditingId = null;
    let modalUploadedFile = null;
    let modalUploadedImagePreview = null;
    let modalIsSubmitting = false;

    // Initialize: listen to Firestore in real-time
    initFirestore();

    function initFirestore() {
        showLoadingGrid();
        unsubscribe = productsRef
            .orderBy('createdAt', 'desc')
            .onSnapshot(
                (snapshot) => {
                    products = [];
                    snapshot.forEach(doc => {
                        products.push({ id: doc.id, ...doc.data() });
                    });
                    renderProducts(searchInput.value);
                },
                (error) => {
                    console.error('Firestore error:', error);
                    showToast('Failed to load products. Check Firebase config.', 'error');
                    productGrid.innerHTML = `
                        <div class="empty-state">
                            <div class="empty-icon">⚠️</div>
                            <h3 class="empty-title">Connection Error</h3>
                            <p class="empty-text">Please check your Firebase config in firebase-config.js</p>
                        </div>
                    `;
                }
            );
    }

    function showLoadingGrid() {
        productGrid.innerHTML = `
            <div class="empty-state">
                <div class="spinner"></div>
                <h3 class="empty-title" style="margin-top:16px">Loading products...</h3>
            </div>
        `;
    }

    // Form Submit (Add or Update)
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!validateForm() || isSubmitting) return;

        // Safety timeout: if Firebase hangs, reset button after 12 seconds
        let submitTimeout = setTimeout(() => {
            console.warn('Submit timed out — Firebase call hung');
            setSubmitting(false);
            showToast('Request timed out. Check your internet or Firebase rules.', 'error');
        }, 12000);

        setSubmitting(true);
        console.log('[Submit] Starting...');

        try {
            // Defensive: ensure Firebase is loaded
            if (typeof db === 'undefined' || !db) {
                throw new Error('Firebase Firestore is not initialized. Check firebase-config.js');
            }
            if (typeof firebase === 'undefined' || !firebase.firestore) {
                throw new Error('Firebase SDK not loaded properly. Check console for script errors.');
            }

            const name = nameInput.value.trim();
            const description = descInput.value.trim() || 'No description provided';
            let imageUrl = null;

            // Upload image to Cloudinary if a new file was selected
            // ISOLATED: if upload fails, we still save the product with a placeholder image
            if (uploadedFile) {
                console.log('[Submit] Uploading image to Cloudinary...');
                showToast('Uploading image...');
                try {
                    imageUrl = await uploadImageToCloudinary(uploadedFile);
                    console.log('[Submit] Image uploaded:', imageUrl);
                } catch (imgErr) {
                    console.warn('[Submit] Image upload failed:', imgErr.message);
                    showToast('Image upload failed, saving without image', 'error');
                    imageUrl = null;
                }
            }

            const timestampValue = firebase.firestore.FieldValue.serverTimestamp();

            console.log('[Submit] Adding new product...');
            const newProduct = {
                name,
                description,
                image: imageUrl || getPlaceholderImage(name),
                createdAt: timestampValue,
                updatedAt: timestampValue
            };

            await productsRef.add(newProduct);
            showToast('Product added successfully');
            console.log('[Submit] Add complete');

            clearForm();
        } catch (error) {
            console.error('[Submit] Error:', error);
            showToast('Failed to save: ' + error.message, 'error');
        } finally {
            clearTimeout(submitTimeout);
            setSubmitting(false);
            console.log('[Submit] Done');
        }
    });

    // Modal Form Submit (Update only)
    modalForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!validateModalForm() || modalIsSubmitting) return;

        let submitTimeout = setTimeout(() => {
            console.warn('Modal submit timed out');
            setModalSubmitting(false);
            showToast('Request timed out. Check your internet or Firebase rules.', 'error');
        }, 12000);

        setModalSubmitting(true);
        console.log('[Modal Submit] Starting...');

        try {
            if (typeof db === 'undefined' || !db) {
                throw new Error('Firebase Firestore is not initialized.');
            }
            if (typeof firebase === 'undefined' || !firebase.firestore) {
                throw new Error('Firebase SDK not loaded properly.');
            }

            const name = modalNameInput.value.trim();
            const description = modalDescInput.value.trim() || 'No description provided';
            let imageUrl = null;

            if (modalUploadedFile) {
                console.log('[Modal Submit] Uploading image to Cloudinary...');
                showToast('Uploading image...');
                try {
                    imageUrl = await uploadImageToCloudinary(modalUploadedFile);
                    console.log('[Modal Submit] Image uploaded:', imageUrl);
                } catch (imgErr) {
                    console.warn('[Modal Submit] Image upload failed:', imgErr.message);
                    showToast('Image upload failed, saving without image', 'error');
                    imageUrl = null;
                }
            }

            const timestampValue = firebase.firestore.FieldValue.serverTimestamp();
            const updateData = {
                name,
                description,
                updatedAt: timestampValue
            };
            if (imageUrl) updateData.image = imageUrl;

            await productsRef.doc(modalEditingId).update(updateData);
            showToast('Product updated successfully');
            console.log('[Modal Submit] Update complete');
            closeModal();
        } catch (error) {
            console.error('[Modal Submit] Error:', error);
            showToast('Failed to update: ' + error.message, 'error');
        } finally {
            clearTimeout(submitTimeout);
            setModalSubmitting(false);
            console.log('[Modal Submit] Done');
        }
    });

    // Validate Modal Form
    function validateModalForm() {
        const name = modalNameInput.value.trim();
        if (!name) {
            modalNameInput.focus();
            showToast('Product name is required', 'error');
            modalNameInput.style.borderColor = '#ef4444';
            setTimeout(() => {
                modalNameInput.style.borderColor = '';
            }, 2000);
            return false;
        }
        return true;
    }

    // Upload image to Cloudinary (unsigned upload via fetch)
    async function uploadImageToCloudinary(file) {
        const { cloudName, uploadPreset } = CLOUDINARY_CONFIG;

        if (!cloudName || cloudName === 'YOUR_CLOUD_NAME') {
            throw new Error('Cloudinary config missing. Check cloudinary-config.js');
        }

        const url = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', uploadPreset);

        const response = await fetch(url, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error?.message || `Upload failed: ${response.status}`);
        }

        const data = await response.json();
        return data.secure_url; // Cloudinary hosted image URL
    }

    // File Input Change
    fileInput.addEventListener('change', handleFileSelect);

    // Browse Button Click
    browseBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fileInput.click();
    });

    // Drag & Drop
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        fileUploadArea.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    fileUploadArea.addEventListener('dragenter', () => fileUploadArea.classList.add('drag-over'));
    fileUploadArea.addEventListener('dragover', () => fileUploadArea.classList.add('drag-over'));
    fileUploadArea.addEventListener('dragleave', (e) => {
        if (!fileUploadArea.contains(e.relatedTarget)) {
            fileUploadArea.classList.remove('drag-over');
        }
    });
    fileUploadArea.addEventListener('drop', (e) => {
        fileUploadArea.classList.remove('drag-over');
        const files = e.dataTransfer.files;
        if (files.length) {
            fileInput.files = files;
            handleFileSelect({ target: fileInput });
        }
    });

    function handleFileSelect(e) {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showToast('Please select an image file', 'error');
            fileInput.value = '';
            return;
        }
        uploadedFile = file;
        const reader = new FileReader();
        reader.onload = (event) => {
            uploadedImagePreview = event.target.result;
            showImagePreview(uploadedImagePreview);
            showToast('Image selected: ' + file.name);
        };
        reader.readAsDataURL(file);
    }

    // Generic image preview helpers
    function showImagePreviewInArea(area, dataUrl) {
        let preview = area.querySelector('.upload-preview');
        if (!preview) {
            preview = document.createElement('img');
            preview.className = 'upload-preview';
            area.appendChild(preview);
        }
        preview.src = dataUrl;
        area.querySelector('.upload-icon-wrapper').style.display = 'none';
        area.querySelector('.upload-text').style.display = 'none';
        area.querySelector('.upload-hint').style.display = 'none';
        area.querySelector('.browse-button').textContent = 'Change Image';
    }

    function clearImagePreviewInArea(area) {
        const preview = area.querySelector('.upload-preview');
        if (preview) preview.remove();
        area.querySelector('.upload-icon-wrapper').style.display = '';
        area.querySelector('.upload-text').style.display = '';
        area.querySelector('.upload-hint').style.display = '';
        area.querySelector('.browse-button').textContent = 'Browse File';
    }

    function showImagePreview(dataUrl) {
        showImagePreviewInArea(fileUploadArea, dataUrl);
    }

    function clearImagePreview() {
        clearImagePreviewInArea(fileUploadArea);
    }

    // Search
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            renderProducts(e.target.value);
        }, 150);
    });

    // Clear Form Button (trash icon)
    clearFormBtn.addEventListener('click', () => {
        clearForm();
    });

    // Export Button (upload icon)
    exportBtn.addEventListener('click', async () => {
        if (products.length === 0) {
            showToast('No products to export', 'error');
            return;
        }
        const dataStr = JSON.stringify(products, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'products.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Products exported successfully');
    });

    // Product Grid Event Delegation (Edit / Delete)
    productGrid.addEventListener('click', (e) => {
        const editBtn = e.target.closest('.edit-btn');
        const deleteBtn = e.target.closest('.delete-btn');

        if (editBtn) {
            e.stopPropagation();
            startEdit(editBtn.dataset.id);
        } else if (deleteBtn) {
            e.stopPropagation();
            deleteProduct(deleteBtn.dataset.id);
        }
    });

    // Render Products
    function renderProducts(filter = '') {
        const query = filter.toLowerCase().trim();
        const filtered = query
            ? products.filter(p =>
                p.name.toLowerCase().includes(query) ||
                p.description.toLowerCase().includes(query)
              )
            : products;

        if (filtered.length === 0) {
            productGrid.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📦</div>
                    <h3 class="empty-title">No products found</h3>
                    <p class="empty-text">Try adjusting your search or add a new product.</p>
                </div>
            `;
            return;
        }

        productGrid.innerHTML = filtered.map((product, index) => `
            <div class="product-card" data-id="${product.id}" style="animation: fadeInUp 0.4s ease ${index * 0.05}s both;">
                <div class="product-image-container">
                    <img src="${product.image || getPlaceholderImage(product.name)}" alt="${escapeHtml(product.name)}" class="product-image" loading="lazy" onerror="this.onerror=null;this.src='https://placehold.co/300x200/e2e8f0/475569?text=No+Image'">
                    <div class="product-actions">
                        <button class="action-button edit-btn" data-id="${product.id}">✎</button>
                    </div>
                </div>
                <div class="product-info">
                    <h3 class="product-name">${escapeHtml(product.name)}</h3>
                    <p class="product-description">${escapeHtml(product.description)}</p>
                    <div class="card-footer">
                        <button class="card-delete-btn delete-btn" data-id="${product.id}">Delete</button>
                    </div>
                </div>
            </div>
        `).join('');
    }

    // Open Edit Modal
    function startEdit(id) {
        const product = products.find(p => p.id === id);
        if (!product) return;

        modalEditingId = id;
        modalNameInput.value = product.name;
        modalDescInput.value = product.description;
        modalUploadedFile = null;
        modalUploadedImagePreview = null;
        modalFileInput.value = '';
        clearImagePreviewInArea(modalFileUploadArea);

        modalOverlay.classList.add('show');
        document.body.style.overflow = 'hidden';
        modalNameInput.focus();
    }

    // Close Edit Modal
    function closeModal() {
        modalOverlay.classList.remove('show');
        document.body.style.overflow = '';
        modalEditingId = null;
        modalUploadedFile = null;
        modalUploadedImagePreview = null;
        modalFileInput.value = '';
        clearImagePreviewInArea(modalFileUploadArea);
        setModalSubmitting(false);
    }

    // Delete Product from Firestore
    async function deleteProduct(id) {
        const product = products.find(p => p.id === id);
        if (!product) return;

        if (!confirm(`Are you sure you want to delete "${product.name}"?`)) return;

        const card = productGrid.querySelector(`[data-id="${id}"]`);
        if (card) {
            card.style.transition = 'all 0.3s ease';
            card.style.transform = 'scale(0.9)';
            card.style.opacity = '0';
        }

        try {
            await productsRef.doc(id).delete();
            showToast('Product deleted');
        } catch (error) {
            console.error('Delete error:', error);
            showToast('Failed to delete product: ' + error.message, 'error');
            if (card) {
                card.style.transform = '';
                card.style.opacity = '';
            }
        }
    }

    // Clear Form
    function clearForm() {
        form.reset();
        uploadedFile = null;
        uploadedImagePreview = null;
        fileInput.value = '';
        clearImagePreview();
    }

    // Validate Form
    function validateForm() {
        const name = nameInput.value.trim();
        if (!name) {
            nameInput.focus();
            showToast('Product name is required', 'error');
            nameInput.style.borderColor = '#ef4444';
            setTimeout(() => {
                nameInput.style.borderColor = '';
            }, 2000);
            return false;
        }
        return true;
    }

    // Loading state on submit button
    function setSubmitting(value) {
        isSubmitting = value;
        submitBtn.disabled = value;
        if (value) {
            submitBtn.classList.add('loading');
            submitBtn.innerHTML = '<span class="btn-spinner"></span> Saving...';
        } else {
            submitBtn.classList.remove('loading');
            submitBtn.innerHTML = '<span>+</span> Add Product';
        }
    }

    // Loading state on modal submit button
    function setModalSubmitting(value) {
        modalIsSubmitting = value;
        modalSubmitBtn.disabled = value;
        if (value) {
            modalSubmitBtn.classList.add('loading');
            modalSubmitBtn.innerHTML = '<span class="btn-spinner"></span> Saving...';
        } else {
            modalSubmitBtn.classList.remove('loading');
            modalSubmitBtn.innerHTML = '<span>✓</span> Update Product';
        }
    }

    // Show Toast Notification
    function showToast(message, type = 'success') {
        const existing = document.querySelector('.toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <span class="toast-icon">${type === 'success' ? '✓' : '✕'}</span>
            <span class="toast-message">${escapeHtml(message)}</span>
        `;
        document.body.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('show'));

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 2800);
    }

    // Helper: Escape HTML
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Helper: Placeholder Image (reliable service)
    function getPlaceholderImage(name) {
        const encoded = encodeURIComponent(name.substring(0, 20));
        return `https://placehold.co/300x200/e2e8f0/475569?text=${encoded}`;
    }

    // Modal File Input Change
    modalFileInput.addEventListener('change', handleModalFileSelect);

    // Modal Browse Button Click
    modalBrowseBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        modalFileInput.click();
    });

    // Modal Drag & Drop
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        modalFileUploadArea.addEventListener(eventName, preventDefaults, false);
    });

    modalFileUploadArea.addEventListener('dragenter', () => modalFileUploadArea.classList.add('drag-over'));
    modalFileUploadArea.addEventListener('dragover', () => modalFileUploadArea.classList.add('drag-over'));
    modalFileUploadArea.addEventListener('dragleave', (e) => {
        if (!modalFileUploadArea.contains(e.relatedTarget)) {
            modalFileUploadArea.classList.remove('drag-over');
        }
    });
    modalFileUploadArea.addEventListener('drop', (e) => {
        modalFileUploadArea.classList.remove('drag-over');
        const files = e.dataTransfer.files;
        if (files.length) {
            modalFileInput.files = files;
            handleModalFileSelect({ target: modalFileInput });
        }
    });

    function handleModalFileSelect(e) {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showToast('Please select an image file', 'error');
            modalFileInput.value = '';
            return;
        }
        modalUploadedFile = file;
        const reader = new FileReader();
        reader.onload = (event) => {
            modalUploadedImagePreview = event.target.result;
            showImagePreviewInArea(modalFileUploadArea, modalUploadedImagePreview);
            showToast('Image selected: ' + file.name);
        };
        reader.readAsDataURL(file);
    }

    // Modal Close Handlers
    modalCloseBtn.addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalOverlay.classList.contains('show')) {
            closeModal();
        }
    });

    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
        if (unsubscribe) unsubscribe();
    });
});
