import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useActingAs } from '../context/ActingAsContext.jsx';
import Status from '../components/Status.jsx';
import { formatMoney, plural } from '../format.js';

// Column sizes from the schema (name VARCHAR(120), category VARCHAR(50),
// price NUMERIC(8,2) > 0). The API checks these too; repeating them here
// lets the form point at the problem before saving.
const MAX_NAME = 120;
const MAX_CATEGORY = 50;
const MAX_PRICE = 999999.99;

// "/manage/menu" — the manager's menu editor (CUD #2, "Menu item CRUD"):
//   GET    /api/restaurants/:id/menu?includeUnavailable=true
//   POST   /api/restaurants/:id/menu-items
//   PUT    /api/menu-items/:id      (edit, and the Available switch)
//   DELETE /api/menu-items/:id      (deleted, or hidden if it was ever ordered)
// Rows are edited in place; one row at a time.
export default function ManageMenuPage() {
  const { user } = useActingAs();
  return <MenuEditor key={user.restaurantId} restaurantId={user.restaurantId} restaurantName={user.restaurantName} />;
}

function MenuEditor({ restaurantId, restaurantName }) {
  const menu = useApi(`/restaurants/${restaurantId}/menu`, { includeUnavailable: true });
  const [editing, setEditing] = useState(null); // null | 'new' | menuItemId
  const [confirmDelete, setConfirmDelete] = useState(null); // menuItemId
  const [busy, setBusy] = useState(null); // menuItemId (or 'new') with a request in flight
  const [rowError, setRowError] = useState(null); // { id, message }
  const [flash, setFlash] = useState(null); // { tone, text }

  const categories = menu.data?.categories ?? [];
  const items = categories.flatMap((c) => c.items.map((i) => ({ ...i, category: c.category })));
  const hiddenCount = items.filter((i) => !i.isAvailable).length;

  // Runs one change, then reloads the menu. Returns true on success.
  const run = async (id, request, successMessage) => {
    setBusy(id);
    setRowError(null);
    try {
      const result = await request();
      setFlash(successMessage(result));
      menu.reload();
      return true;
    } catch (err) {
      setRowError({ id, message: err.message });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const startEdit = (id) => { setEditing(id); setConfirmDelete(null); setRowError(null); };

  const save = async (id, values) => {
    const ok = id === 'new'
      ? await run('new', () => api.post(`/restaurants/${restaurantId}/menu-items`, values),
        ({ menuItem }) => ({ tone: 'ok', text: `Added ${menuItem.name}.` }))
      : await run(id, () => api.put(`/menu-items/${id}`, values),
        ({ menuItem }) => ({ tone: 'ok', text: `Saved ${menuItem.name}.` }));
    if (ok) setEditing(null);
  };

  const toggleAvailable = (item) => run(
    item.menuItemId,
    () => api.put(`/menu-items/${item.menuItemId}`, {
      name: item.name, category: item.category, price: item.price, isAvailable: !item.isAvailable,
    }),
    ({ menuItem }) => ({
      tone: 'ok',
      text: menuItem.isAvailable ? `${menuItem.name} is back on the menu.` : `${menuItem.name} is hidden from customers.`,
    }),
  );

  const remove = async (item) => {
    const ok = await run(item.menuItemId, () => api.delete(`/menu-items/${item.menuItemId}`), (result) => (
      result.result === 'deleted'
        ? { tone: 'ok', text: `Deleted ${item.name}.` }
        : {
          tone: 'warning',
          text: `${item.name} is in past orders, so it was hidden from the menu instead of deleted (order history keeps it). Switch "Available" back on to restore it.`,
        }
    ));
    if (ok) setConfirmDelete(null);
  };

  if (!menu.data) {
    return (
      <section>
        <h1>Menu — {restaurantName}</h1>
        <Status loading={menu.loading} error={menu.error} onRetry={menu.reload} />
      </section>
    );
  }

  const errorFor = (id) => (rowError?.id === id ? rowError.message : null);
  const categoryNames = categories.map((c) => c.category);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Menu — {restaurantName}</h1>
          <p className="muted">
            {plural(items.length, 'item')}{hiddenCount > 0 && ` · ${hiddenCount} hidden from customers`} ·{' '}
            <Link to={`/restaurants/${restaurantId}`}>See what customers see</Link>
          </p>
        </div>
        <button type="button" onClick={() => startEdit('new')} disabled={editing === 'new'}>+ Add item</button>
      </div>

      {flash && (
        <div className={`notice-inline flash${flash.tone === 'warning' ? ' warning' : ' ok'}`} role="status">
          <span>{flash.text}</span>
          <button type="button" className="link-button" onClick={() => setFlash(null)} aria-label="Dismiss">Dismiss</button>
        </div>
      )}
      {menu.error && <Status error={menu.error} onRetry={menu.reload} />}

      <div className="table-wrap card flush">
        <table className={`data-table menu-table${menu.loading ? ' stale' : ''}`}>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Category</th>
              <th scope="col" className="num">Price</th>
              <th scope="col">Available</th>
              <th scope="col" className="actions-col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {editing === 'new' && (
              <EditorRow
                categories={categoryNames}
                saving={busy === 'new'}
                error={errorFor('new')}
                onSave={(values) => save('new', values)}
                onCancel={() => { setEditing(null); setRowError(null); }}
              />
            )}
            {items.length === 0 && editing !== 'new' && (
              <tr><td colSpan={5} className="empty-cell">No menu items yet. Add your first dish.</td></tr>
            )}
            {categories.map((c) => (
              <Fragment key={c.category}>
                <tr className="group-row"><th colSpan={5} scope="colgroup">{c.category}</th></tr>
                {c.items.map((raw) => {
                  const item = { ...raw, category: c.category };
                  if (editing === item.menuItemId) {
                    return (
                      <EditorRow
                        key={item.menuItemId}
                        item={item}
                        categories={categoryNames}
                        saving={busy === item.menuItemId}
                        error={errorFor(item.menuItemId)}
                        onSave={(values) => save(item.menuItemId, values)}
                        onCancel={() => { setEditing(null); setRowError(null); }}
                      />
                    );
                  }
                  return (
                    <ItemRow
                      key={item.menuItemId}
                      item={item}
                      busy={busy === item.menuItemId}
                      error={errorFor(item.menuItemId)}
                      confirming={confirmDelete === item.menuItemId}
                      onEdit={() => startEdit(item.menuItemId)}
                      onToggle={() => toggleAvailable(item)}
                      onAskDelete={() => { setConfirmDelete(item.menuItemId); setRowError(null); }}
                      onDelete={() => remove(item)}
                      onKeep={() => setConfirmDelete(null)}
                    />
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ItemRow({ item, busy, error, confirming, onEdit, onToggle, onAskDelete, onDelete, onKeep }) {
  return (
    <>
      <tr className={item.isAvailable ? undefined : 'muted-row'}>
        <td>
          {item.name}
          {!item.isAvailable && <span className="badge inline-badge">Hidden</span>}
        </td>
        <td>{item.category}</td>
        <td className="num">{formatMoney(item.price)}</td>
        <td>
          <label className="switch">
            <input
              type="checkbox"
              role="switch"
              checked={item.isAvailable}
              disabled={busy}
              onChange={onToggle}
              aria-label={`${item.name} available`}
            />
            <span aria-hidden="true" />
          </label>
        </td>
        <td className="actions-col">
          {confirming ? (
            <span className="confirm">
              <span>Delete {item.name}?</span>
              <button type="button" className="danger" onClick={onDelete} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button>
              <button type="button" className="secondary" onClick={onKeep} disabled={busy}>Keep</button>
            </span>
          ) : (
            <span className="row-actions">
              <button type="button" className="secondary" onClick={onEdit} disabled={busy} aria-label={`Edit ${item.name}`}>Edit</button>
              <button type="button" className="secondary danger-text" onClick={onAskDelete} disabled={busy} aria-label={`Delete ${item.name}`}>Delete</button>
            </span>
          )}
        </td>
      </tr>
      {error && <tr className="error-row"><td colSpan={5} role="alert">{error}</td></tr>}
    </>
  );
}

// Checks the fields; returns { values } ready for the API, or { errors }.
function validate(form) {
  const errors = {};
  const name = form.name.trim();
  const category = form.category.trim();
  const price = Number(form.price);
  if (!name) errors.name = 'Name is required.';
  else if (name.length > MAX_NAME) errors.name = `At most ${MAX_NAME} characters.`;
  if (!category) errors.category = 'Category is required.';
  else if (category.length > MAX_CATEGORY) errors.category = `At most ${MAX_CATEGORY} characters.`;
  if (form.price.trim() === '' || !Number.isFinite(price)) errors.price = 'Enter a price.';
  else if (price <= 0) errors.price = 'Price must be more than $0.';
  else if (price > MAX_PRICE) errors.price = `At most ${formatMoney(MAX_PRICE)}.`;
  else if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-9) errors.price = 'Use at most 2 decimal places.';
  if (Object.keys(errors).length) return { errors };
  return { values: { name, category, price, isAvailable: form.isAvailable } };
}

// A table row with inputs, for adding (no item) or editing an item.
// Enter saves, Escape cancels.
function EditorRow({ item, categories, saving, error, onSave, onCancel }) {
  const [form, setForm] = useState(() => ({
    name: item?.name ?? '',
    category: item?.category ?? '',
    price: item ? item.price.toFixed(2) : '',
    isAvailable: item?.isAvailable ?? true,
  }));
  const [errors, setErrors] = useState({});
  const label = item ? item.name : 'new item';
  const listId = `categories-${item?.menuItemId ?? 'new'}`;

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((errs) => ({ ...errs, [field]: undefined }));
  };
  const submit = () => {
    const result = validate(form);
    if (result.errors) setErrors(result.errors);
    else onSave(result.values);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    if (e.key === 'Escape') onCancel();
  };

  return (
    <>
      <tr className="editor-row" onKeyDown={onKeyDown}>
        <td>
          <input
            value={form.name}
            onChange={set('name')}
            maxLength={MAX_NAME}
            placeholder="Dish name"
            aria-label={`Name of ${label}`}
            aria-invalid={Boolean(errors.name)}
            autoFocus
          />
          {errors.name && <div className="field-error">{errors.name}</div>}
        </td>
        <td>
          <input
            value={form.category}
            onChange={set('category')}
            maxLength={MAX_CATEGORY}
            list={listId}
            placeholder="e.g. Appetizer"
            aria-label={`Category of ${label}`}
            aria-invalid={Boolean(errors.category)}
          />
          <datalist id={listId}>{categories.map((c) => <option key={c} value={c} />)}</datalist>
          {errors.category && <div className="field-error">{errors.category}</div>}
        </td>
        <td className="num">
          <input
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={form.price}
            onChange={set('price')}
            placeholder="0.00"
            className="price-input"
            aria-label={`Price of ${label}`}
            aria-invalid={Boolean(errors.price)}
          />
          {errors.price && <div className="field-error">{errors.price}</div>}
        </td>
        <td>
          <label className="switch">
            <input type="checkbox" role="switch" checked={form.isAvailable} onChange={set('isAvailable')} aria-label={`${label} available`} />
            <span aria-hidden="true" />
          </label>
        </td>
        <td className="actions-col">
          <span className="row-actions">
            <button type="button" onClick={submit} disabled={saving}>{saving ? 'Saving…' : item ? 'Save' : 'Add'}</button>
            <button type="button" className="secondary" onClick={onCancel} disabled={saving}>Cancel</button>
          </span>
        </td>
      </tr>
      {error && <tr className="error-row"><td colSpan={5} role="alert">{error}</td></tr>}
    </>
  );
}
