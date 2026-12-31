// Genz Mall: cart + Cash on Delivery order
(() => {
  const cart = new Map();
  const el = (tag, text, parent) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };

  const box = el('div');
  box.className = 'p';
  box.style.margin = '12px 0';
  el('h3', 'Aapka cart', box);
  const lines = el('div', '', box);
  const total = el('b', '', box);
  const field = (hint, type) => {
    const i = el('input', '', box);
    i.placeholder = hint;
    i.type = type || 'text';
    return i;
  };
  const cname = field('Aapka naam');
  const cmob = field('Mobile number (10 ank)', 'tel');
  const caddr = field('Poora address');
  const cpin = field('Pin code', 'tel');
  const buy = el('button', 'Order karein (Cash on Delivery)', box);
  const orders = el('div');
  $('items').before(box);
  $('items').after(orders);

  function draw() {
    lines.textContent = '';
    let sum = 0;
    cart.forEach((c, id) => {
      sum += c.price * c.qty;
      const row = el('div', c.name + ' x ' + c.qty + ' = ₹' + c.price * c.qty, lines);
      el('button', 'Ek kam karein', row).onclick = () => {
        if (--c.qty < 1) cart.delete(id);
        draw();
      };
    });
    total.textContent = cart.size ? 'Total: ₹' + sum : 'Cart khali hai';
  }

  async function showOrders(user) {
    orders.textContent = '';
    for (const [key, title] of [['buyerId', 'Mere order'], ['sellerId', 'Mujhe mile order']]) {
      const list = await db.collection('orders').where(key, '==', user.uid).get();
      if (list.empty) continue;
      el('h3', title, orders);
      list.forEach(doc => {
        const o = doc.data();
        const d = el('div', '', orders);
        d.className = 'p';
        d.style.marginBottom = '8px';
        el('div', o.items.map(i => i.name + ' x ' + i.qty).join(', ') + ' : ₹' + o.total, d);
        el('div', 'Status: ' + o.status, d);
        if (key === 'sellerId') {
          el('div', o.name + ', ' + o.mobile + ', ' + o.address + ' - ' + o.pin, d);
          for (const s of ['Pack ho gaya', 'Raaste mein', 'Pahunch gaya']) {
            el('button', s, d).onclick = async () => {
              try { await doc.ref.update({ status: s }); await showOrders(user); } catch (e) { fail(e); }
            };
          }
        }
      });
    }
  }

  const oldLoad = load;
  load = async user => {
    await oldLoad(user);
    const list = await db.collection('products').get();
    const cards = $('items').children;
    list.docs.forEach((doc, n) => {
      const p = {};
      for (const [k, v] of Object.entries(doc.data())) p[k.trim().toLowerCase()] = v;
      if (!cards[n] || (p.stock !== undefined && !(Number(p.stock) > 0))) return;
      el('button', 'Cart mein daalein', cards[n]).onclick = () => {
        const c = cart.get(doc.id) || {
          name: String(p.name || '').trim(), price: Number(p.price),
          sellerId: p.sellerid || '', qty: 0
        };
        if (p.stock !== undefined && c.qty >= Number(p.stock)) return;
        c.qty++;
        cart.set(doc.id, c);
        draw();
        $('msg').textContent = 'Cart mein jud gaya';
      };
    });
    await showOrders(user);
  };

  buy.onclick = async () => {
    const name = cname.value.trim(), mobile = cmob.value.trim();
    const address = caddr.value.trim(), pin = cpin.value.trim();
    if (!cart.size || !name || !/^[6-9]\d{9}$/.test(mobile) || address.length < 10 || !/^\d{6}$/.test(pin)) {
      $('msg').textContent = 'Cart mein saman, naam, mobile, address aur pin sahi bharein.';
      return;
    }
    buy.disabled = true;
    try {
      // har dukaandaar ka alag order
      const groups = {};
      cart.forEach((c, id) => (groups[c.sellerId] ||= []).push({ id, name: c.name, price: c.price, qty: c.qty }));
      const batch = db.batch();
      for (const [sellerId, items] of Object.entries(groups)) {
        batch.set(db.collection('orders').doc(), {
          buyerId: auth.currentUser.uid, sellerId, items, name, mobile, address, pin,
          total: items.reduce((s, i) => s + i.price * i.qty, 0),
          status: 'Naya',
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
      await batch.commit();
      cart.clear();
      draw();
      await showOrders(auth.currentUser);
      $('msg').textContent = 'Order ho gaya!';
    } catch (e) { fail(e); }
    buy.disabled = false;
  };

  auth.onAuthStateChanged(() => { cart.clear(); draw(); orders.textContent = ''; });
})();
