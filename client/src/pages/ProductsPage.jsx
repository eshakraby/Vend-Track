import { useEffect, useState } from 'react';
import { Plus, Search, Edit2, Trash2, DollarSign, Boxes, AlertTriangle, Upload, X } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import ProductThumbnail from '../components/ProductThumbnail';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDate } from '../utils/formatters';

const EMPTY_PRODUCT = {
  product_code: '',
  name: '',
  category: 'Beverages',
  price: '1.50',
  minimum_stock_level: 5,
  expiry_date: '',
  description: '',
  image_url: '',
  machine_id: '',
  quantity: 10,
  slot_code: 'A1',
};

const CATEGORIES = ['Beverages', 'Snacks', 'Healthy', 'Dairy & Coffee', 'Confectionery'];

export default function ProductsPage() {
  const { showToast } = useToast();
  const { isEvaluator } = useAuth();
  const [products, setProducts] = useState([]);
  const [machines, setMachines] = useState([]);
  const [categories, setCategories] = useState(CATEGORIES);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [machineFilter, setMachineFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState(EMPTY_PRODUCT);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Quick Price Update Modal
  const [priceModalProduct, setPriceModalProduct] = useState(null);
  const [newPrice, setNewPrice] = useState('');

  // Quick Stock Modal
  const [stockModalProduct, setStockModalProduct] = useState(null);
  const [stockForm, setStockForm] = useState({
    machine_id: '',
    change_type: 'Stock In',
    amount: 5,
    slot_code: 'A1',
    notes: '',
  });
  const [stockError, setStockError] = useState('');

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const [prodRes, machRes] = await Promise.all([
        api.get('/products', {
          params: {
            search,
            category: categoryFilter,
            machine_id: machineFilter,
            low_stock: lowStockOnly ? 'true' : '',
          },
        }),
        api.get('/machines'),
      ]);
      setProducts(prodRes.data.products);
      if (prodRes.data.categories?.length) {
        setCategories(Array.from(new Set([...CATEGORIES, ...prodRes.data.categories])));
      }
      setMachines(machRes.data.machines);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load products.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchProducts, 200);
    return () => clearTimeout(timer);
  }, [search, categoryFilter, machineFilter, lowStockOnly]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({
      ...EMPTY_PRODUCT,
      machine_id: machines[0]?.id ? String(machines[0].id) : '',
    });
    setFormError('');
    setUploadingImage(false);
    setFormOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setFormData({
      product_code: product.product_code,
      name: product.name,
      category: product.category,
      price: String(product.price),
      minimum_stock_level: product.minimum_stock_level,
      expiry_date: product.expiry_date || '',
      description: product.description || '',
      image_url: product.image_url || '',
      machine_id: '',
      quantity: 0,
      slot_code: '',
    });
    setFormError('');
    setUploadingImage(false);
    setFormOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setFormError('Invalid image format. Please choose a JPEG, PNG, or WebP file.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Image file size must be 2 MB or smaller.');
      return;
    }

    setFormError('');
    setUploadingImage(true);
    try {
      const payload = new FormData();
      payload.append('image', file);
      const res = await api.post('/products/upload-image', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFormData((prev) => ({ ...prev, image_url: res.data.image_url }));
      showToast('Product image uploaded.');
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to upload image. You can still paste an image URL.'));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formData.name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    if (Number(formData.price) < 0 || formData.price === '') {
      setFormError('Please enter a valid price.');
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await api.put(`/products/${editingProduct.id}`, formData);
        showToast('Product updated successfully.');
      } else {
        await api.post('/products', formData);
        showToast('Product added successfully.');
      }
      setFormOpen(false);
      fetchProducts();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePriceUpdate = async (e) => {
    e.preventDefault();
    if (Number(newPrice) < 0 || newPrice === '') {
      showToast('Enter a valid non-negative price.', 'error');
      return;
    }
    try {
      await api.patch(`/products/${priceModalProduct.id}/price`, { price: Number(newPrice) });
      showToast(`Price updated for ${priceModalProduct.name}.`);
      setPriceModalProduct(null);
      fetchProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update price.'), 'error');
    }
  };

  const openStockModal = (product) => {
    setStockModalProduct(product);
    const defaultMachineId = product.assigned_machines[0]?.machine_id || machines[0]?.id || '';
    const defaultSlot = product.assigned_machines[0]?.slot_code || 'A1';
    setStockForm({
      machine_id: String(defaultMachineId),
      change_type: 'Stock In',
      amount: 5,
      slot_code: defaultSlot,
      notes: '',
    });
    setStockError('');
  };

  const handleStockUpdate = async (e) => {
    e.preventDefault();
    setStockError('');
    try {
      await api.post('/inventory/update', {
        machine_id: Number(stockForm.machine_id),
        product_id: stockModalProduct.id,
        change_type: stockForm.change_type,
        amount: Number(stockForm.amount),
        new_quantity: Number(stockForm.amount),
        slot_code: stockForm.slot_code,
        notes: stockForm.notes,
      });
      showToast(`Stock updated for ${stockModalProduct.name}.`);
      setStockModalProduct(null);
      fetchProducts();
    } catch (err) {
      setStockError(getErrorMessage(err, 'Failed to update stock.'));
    }
  };

  const handleDelete = async (product) => {
    if (!window.confirm(`Delete product ${product.product_code} (${product.name})?`)) return;
    try {
      await api.delete(`/products/${product.id}`);
      showToast('Product deleted.');
      fetchProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Cannot delete product.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Product Management</h2>
          <p className="page-subtitle">Manage vending catalog, pricing, expiry dates, and machine assignments.</p>
        </div>
        {!isEvaluator && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={17} /> Add Product
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Search by product ID, name, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select filter-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <select
            className="select filter-select"
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
          >
            <option value="">All Machines</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>{m.machine_code} — {m.name}</option>
            ))}
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
            />
            Low Stock Only
          </label>
        </div>

        {loading ? (
          <LoadingState message="Loading products..." />
        ) : products.length === 0 ? (
          <EmptyState title="No products found" description="Adjust your search/filters or add a new product." />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product ID</th>
                  <th>Product Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Total Qty</th>
                  <th>Min Level</th>
                  <th>Expiry Date</th>
                  <th>Assigned Machines</th>
                  {!isEvaluator && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td><span className="code-pill">{p.product_code}</span></td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <ProductThumbnail src={p.image_url} alt={p.name} size={40} />
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong>{p.name}</strong>
                          {p.is_low_stock && (
                            <span className="badge badge-warning" title="Low stock in one or more machines">
                              <AlertTriangle size={12} /> Low
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td><span className="badge badge-info">{p.category}</span></td>
                    <td><strong>{formatCurrency(p.price)}</strong></td>
                    <td><strong>{p.total_quantity}</strong></td>
                    <td>{p.minimum_stock_level}</td>
                    <td>{formatDate(p.expiry_date)}</td>
                    <td>
                      {p.assigned_machines.length === 0 ? (
                        <span className="badge badge-neutral">Unassigned</span>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {p.assigned_machines.map((am) => (
                            <span
                              key={am.inventory_id}
                              className={`badge ${am.quantity <= am.minimum_stock_level ? 'badge-warning' : 'badge-teal'}`}
                            >
                              {am.machine_code}: {am.quantity}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    {!isEvaluator && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Manage Stock"
                            onClick={() => openStockModal(p)}
                          >
                            <Boxes size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Update Price"
                            onClick={() => {
                              setPriceModalProduct(p);
                              setNewPrice(String(p.price));
                            }}
                          >
                            <DollarSign size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Edit Product"
                            onClick={() => openEditModal(p)}
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon danger"
                            title="Delete Product"
                            onClick={() => handleDelete(p)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProduct ? `Edit Product (${editingProduct.product_code})` : 'Add New Product'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="product-form" className="btn btn-primary" disabled={saving || uploadingImage}>
              {saving ? 'Saving...' : uploadingImage ? 'Uploading Image...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="product-form" onSubmit={handleSaveProduct}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Product Code (optional auto)</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. PRD-016"
                value={formData.product_code}
                onChange={(e) => setFormData({ ...formData, product_code: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category *</label>
              <select
                className="select"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="form-group full">
              <label className="form-label">Product Name *</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Mango Smoothie 300ml"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Unit Price ($) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Minimum Stock Level *</label>
              <input
                type="number"
                min="0"
                className="input"
                value={formData.minimum_stock_level}
                onChange={(e) => setFormData({ ...formData, minimum_stock_level: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Expiry Date</label>
              <input
                type="date"
                className="input"
                value={formData.expiry_date}
                onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
              />
            </div>
            {!editingProduct && (
              <>
                <div className="form-group">
                  <label className="form-label">Assign to Machine (optional)</label>
                  <select
                    className="select"
                    value={formData.machine_id}
                    onChange={(e) => setFormData({ ...formData, machine_id: e.target.value })}
                  >
                    <option value="">— Do not assign yet —</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>{m.machine_code} — {m.name}</option>
                    ))}
                  </select>
                </div>
                {formData.machine_id && (
                  <>
                    <div className="form-group">
                      <label className="form-label">Initial Stock Quantity</label>
                      <input
                        type="number"
                        min="0"
                        className="input"
                        value={formData.quantity}
                        onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Slot Code</label>
                      <input
                        type="text"
                        className="input"
                        placeholder="e.g. A1"
                        value={formData.slot_code}
                        onChange={(e) => setFormData({ ...formData, slot_code: e.target.value })}
                      />
                    </div>
                  </>
                )}
              </>
            )}
            <div className="form-group full">
              <label className="form-label">Product Image (Upload or URL)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1, minWidth: 200 }}
                  placeholder="https://... or upload an image file"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                />
                <label className="btn btn-secondary btn-sm" style={{ cursor: uploadingImage ? 'not-allowed' : 'pointer' }}>
                  <Upload size={14} />
                  {uploadingImage ? 'Uploading...' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploadingImage}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
              {formData.image_url && (
                <div className="image-preview-box">
                  <ProductThumbnail src={formData.image_url} alt={formData.name || 'Preview'} size={52} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>Image Preview</div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        color: 'var(--text-muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formData.image_url}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-icon danger"
                    title="Remove image"
                    onClick={() => setFormData({ ...formData, image_url: '' })}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>
            <div className="form-group full">
              <label className="form-label">Description</label>
              <textarea
                rows="2"
                className="textarea"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Quick Price Update Modal */}
      <Modal
        isOpen={Boolean(priceModalProduct)}
        onClose={() => setPriceModalProduct(null)}
        title={priceModalProduct ? `Update Price — ${priceModalProduct.name}` : 'Update Price'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPriceModalProduct(null)}>
              Cancel
            </button>
            <button type="submit" form="price-form" className="btn btn-primary">
              Update Price
            </button>
          </>
        }
      >
        <form id="price-form" onSubmit={handlePriceUpdate}>
          <div className="form-group">
            <label className="form-label">New Unit Price ($)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              required
            />
          </div>
        </form>
      </Modal>

      {/* Quick Stock Update Modal */}
      <Modal
        isOpen={Boolean(stockModalProduct)}
        onClose={() => setStockModalProduct(null)}
        title={stockModalProduct ? `Manage Stock — ${stockModalProduct.name}` : 'Manage Stock'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setStockModalProduct(null)}>
              Cancel
            </button>
            <button type="submit" form="quick-stock-form" className="btn btn-primary">
              Apply Stock Change
            </button>
          </>
        }
      >
        {stockError && <div className="form-error">{stockError}</div>}
        <form id="quick-stock-form" onSubmit={handleStockUpdate}>
          <div className="form-group">
            <label className="form-label">Target Machine *</label>
            <select
              className="select"
              value={stockForm.machine_id}
              onChange={(e) => setStockForm({ ...stockForm, machine_id: e.target.value })}
              required
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>{m.machine_code} — {m.name}</option>
              ))}
            </select>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Operation *</label>
              <select
                className="select"
                value={stockForm.change_type}
                onChange={(e) => setStockForm({ ...stockForm, change_type: e.target.value })}
              >
                <option value="Stock In">Stock In (+)</option>
                <option value="Stock Out">Stock Out (-)</option>
                <option value="Adjustment">Adjustment (Set Exact Qty)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">
                {stockForm.change_type === 'Adjustment' ? 'New Exact Quantity *' : 'Quantity Amount *'}
              </label>
              <input
                type="number"
                min={stockForm.change_type === 'Adjustment' ? '0' : '1'}
                className="input"
                value={stockForm.amount}
                onChange={(e) => setStockForm({ ...stockForm, amount: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Slot Code</label>
              <input
                type="text"
                className="input"
                value={stockForm.slot_code}
                onChange={(e) => setStockForm({ ...stockForm, slot_code: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <input
                type="text"
                className="input"
                placeholder="Reason for change"
                value={stockForm.notes}
                onChange={(e) => setStockForm({ ...stockForm, notes: e.target.value })}
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
