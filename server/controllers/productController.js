const { db, runInTransaction } = require('../database/db');
const { generateNextCode, parsePositiveInt, parseNonNegativeInt } = require('../utils/codeGenerator');
const { uploadProductImageBuffer } = require('../utils/cloudinary');

function validateImageUrl(value) {
  if (value === undefined || value === null) {
    return { valid: true, value: '' };
  }
  if (typeof value !== 'string') {
    return { valid: false, message: 'Image URL must be a string.' };
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  if (trimmed.length > 1000) {
    return { valid: false, message: 'Image URL must be 1000 characters or fewer.' };
  }

  // Allow relative app-served paths like /images/products/cola.png (disallow protocol-relative //)
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || /\s/.test(trimmed)) {
      return { valid: false, message: 'Image URL path is invalid.' };
    }
    return { valid: true, value: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, message: 'Image URL must use http://, https://, or a relative / path.' };
    }
    return { valid: true, value: trimmed };
  } catch (_) {
    return { valid: false, message: 'Please provide a valid image URL (http://, https://, or / path).' };
  }
}

function enrichProductsWithAssignments(products) {
  const assignments = db.prepare(`
    SELECT
      i.id AS inventory_id,
      i.product_id,
      i.machine_id,
      i.quantity,
      i.minimum_stock_level,
      i.slot_code,
      m.machine_code,
      m.name AS machine_name,
      m.status AS machine_status
    FROM inventory i
    JOIN machines m ON i.machine_id = m.id
    ORDER BY m.machine_code ASC
  `).all();

  const map = new Map();
  for (const row of assignments) {
    if (!map.has(row.product_id)) {
      map.set(row.product_id, []);
    }
    map.get(row.product_id).push(row);
  }

  return products.map((product) => {
    const machineList = map.get(product.id) || [];
    const totalQuantity = machineList.reduce((sum, item) => sum + item.quantity, 0);
    const hasLowStockSlot = machineList.some((item) => item.quantity <= item.minimum_stock_level);
    const isLowStock = machineList.length === 0 ? true : hasLowStockSlot;

    return {
      ...product,
      total_quantity: totalQuantity,
      assigned_machines: machineList,
      is_low_stock: isLowStock,
    };
  });
}

function getAllProducts(req, res, next) {
  try {
    const { search = '', category = '', machine_id = '', low_stock = '' } = req.query;
    const conditions = [];
    const params = [];

    if (search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push('(p.product_code LIKE ? OR p.name LIKE ? OR p.category LIKE ?)');
      params.push(term, term, term);
    }

    if (category.trim()) {
      conditions.push('p.category = ?');
      params.push(category.trim());
    }

    if (machine_id) {
      const mId = parsePositiveInt(machine_id);
      if (mId) {
        conditions.push('EXISTS (SELECT 1 FROM inventory inv WHERE inv.product_id = p.id AND inv.machine_id = ?)');
        params.push(mId);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT p.*
      FROM products p
      ${whereClause}
      ORDER BY p.id DESC
    `).all(...params);

    let enriched = enrichProductsWithAssignments(rows);
    if (low_stock === 'true') {
      enriched = enriched.filter((p) => p.is_low_stock);
    }

    const categories = db.prepare('SELECT DISTINCT category FROM products ORDER BY category ASC').all().map((r) => r.category);

    res.json({ products: enriched, categories });
  } catch (error) {
    next(error);
  }
}

function getProductById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const [enriched] = enrichProductsWithAssignments([product]);
    res.json({ product: enriched });
  } catch (error) {
    next(error);
  }
}

function createProduct(req, res, next) {
  try {
    const {
      product_code,
      name,
      category,
      price,
      minimum_stock_level = 5,
      expiry_date = '',
      description = '',
      image_url = '',
      machine_id,
      quantity = 0,
      slot_code = '',
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Product name is required.' });
    }
    if (!category || !String(category).trim()) {
      return res.status(400).json({ message: 'Product category is required.' });
    }

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ message: 'Price must be a valid non-negative number.' });
    }

    const minStock = parseNonNegativeInt(minimum_stock_level);
    if (minStock === null) {
      return res.status(400).json({ message: 'Minimum stock level must be a non-negative integer.' });
    }

    const initialQty = parseNonNegativeInt(quantity);
    if (initialQty === null) {
      return res.status(400).json({ message: 'Initial quantity must be a non-negative integer.' });
    }

    const imageValidation = validateImageUrl(image_url);
    if (!imageValidation.valid) {
      return res.status(400).json({ message: imageValidation.message });
    }

    const code = product_code && String(product_code).trim()
      ? String(product_code).trim().toUpperCase()
      : generateNextCode('products', 'product_code', 'PRD', 1);

    const createdProduct = runInTransaction(() => {
      const info = db.prepare(`
        INSERT INTO products (product_code, name, category, price, minimum_stock_level, expiry_date, description, image_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        code,
        String(name).trim(),
        String(category).trim(),
        Number(parsedPrice.toFixed(2)),
        minStock,
        expiry_date ? String(expiry_date).trim() : null,
        String(description || '').trim(),
        imageValidation.value
      );

      const newProductId = Number(info.lastInsertRowid);

      if (machine_id) {
        const mId = parsePositiveInt(machine_id);
        if (!mId) {
          const err = new Error('Invalid assigned vending machine ID.');
          err.statusCode = 400;
          throw err;
        }
        const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(mId);
        if (!machine) {
          const err = new Error('Assigned vending machine not found.');
          err.statusCode = 404;
          throw err;
        }

        const currentMachineStock = db
          .prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory WHERE machine_id = ?')
          .get(mId).total;

        if (currentMachineStock + initialQty > machine.total_capacity) {
          const err = new Error(
            `Cannot assign ${initialQty} units. Machine ${machine.machine_code} has only ${machine.total_capacity - currentMachineStock} capacity remaining.`
          );
          err.statusCode = 400;
          throw err;
        }

        db.prepare(`
          INSERT INTO inventory (machine_id, product_id, quantity, minimum_stock_level, slot_code, updated_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'))
        `).run(mId, newProductId, initialQty, minStock, String(slot_code || 'A1').trim().toUpperCase());

        if (initialQty > 0) {
          db.prepare(`
            INSERT INTO inventory_logs (product_id, machine_id, previous_quantity, new_quantity, change_amount, change_type, notes)
            VALUES (?, ?, 0, ?, ?, 'Stock In', ?)
          `).run(newProductId, mId, initialQty, initialQty, 'Initial product stock assignment');
        }
      }

      return db.prepare('SELECT * FROM products WHERE id = ?').get(newProductId);
    });

    const [enriched] = enrichProductsWithAssignments([createdProduct]);
    res.status(201).json({
      message: 'Product created successfully.',
      product: enriched,
    });
  } catch (error) {
    next(error);
  }
}

function updateProduct(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }

    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const {
      product_code = existing.product_code,
      name = existing.name,
      category = existing.category,
      price = existing.price,
      minimum_stock_level = existing.minimum_stock_level,
      expiry_date = existing.expiry_date,
      description = existing.description,
      image_url = existing.image_url,
    } = req.body;

    if (!String(name).trim()) {
      return res.status(400).json({ message: 'Product name cannot be empty.' });
    }
    if (!String(category).trim()) {
      return res.status(400).json({ message: 'Product category cannot be empty.' });
    }

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ message: 'Price must be a valid non-negative number.' });
    }

    const minStock = parseNonNegativeInt(minimum_stock_level);
    if (minStock === null) {
      return res.status(400).json({ message: 'Minimum stock level must be a non-negative integer.' });
    }

    const imageValidation = validateImageUrl(image_url);
    if (!imageValidation.valid) {
      return res.status(400).json({ message: imageValidation.message });
    }

    runInTransaction(() => {
      db.prepare(`
        UPDATE products
        SET product_code = ?, name = ?, category = ?, price = ?, minimum_stock_level = ?, expiry_date = ?, description = ?, image_url = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        String(product_code).trim().toUpperCase(),
        String(name).trim(),
        String(category).trim(),
        Number(parsedPrice.toFixed(2)),
        minStock,
        expiry_date ? String(expiry_date).trim() : null,
        String(description || '').trim(),
        imageValidation.value,
        id
      );

      // Keep inventory minimum_stock_level synchronized if default threshold changed
      db.prepare('UPDATE inventory SET minimum_stock_level = ? WHERE product_id = ?').run(minStock, id);
    });

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    const [enriched] = enrichProductsWithAssignments([updated]);

    res.json({
      message: 'Product updated successfully.',
      product: enriched,
    });
  } catch (error) {
    next(error);
  }
}

function updateProductPrice(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }

    const parsedPrice = Number(req.body.price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ message: 'Price must be a valid non-negative number.' });
    }

    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    db.prepare(`
      UPDATE products SET price = ?, updated_at = datetime('now') WHERE id = ?
    `).run(Number(parsedPrice.toFixed(2)), id);

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json({
      message: 'Product price updated successfully.',
      product: updated,
    });
  } catch (error) {
    next(error);
  }
}

function deleteProduct(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }

    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const txnCount = db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE product_id = ?').get(id);
    if (txnCount.count > 0) {
      return res.status(409).json({
        message: 'Cannot delete this product because it is linked to existing transactions.',
      });
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.json({ message: 'Product deleted successfully.' });
  } catch (error) {
    next(error);
  }
}

async function uploadProductImage(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please select an image file to upload.' });
    }

    const result = await uploadProductImageBuffer(req.file.buffer);
    res.json({
      message: 'Product image uploaded successfully.',
      image_url: result.secure_url,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  updateProductPrice,
  deleteProduct,
  uploadProductImage,
};
