// server.js
const express = require('express');
const bodyParser = require('body-parser');
const Database = require('better-sqlite3');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const session = require('express-session');

const db = new Database('database.db');
const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Servir frontend estático
app.use('/', express.static('public'));

// Session simple (para demo)
app.use(session({
  secret: 'secreto_tienda',
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 3600000 }
}));

// ---------- AUTH ----------
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM usuarios WHERE username=?').get(username);
  if (!user) return res.json({ ok: false, msg: 'Usuario no encontrado' });
  if (!bcrypt.compareSync(password, user.password)) return res.json({ ok: false, msg: 'Contraseña incorrecta' });
  // Guardar session
  req.session.user = { id: user.id, username: user.username, nombre: user.nombre, rol: user.rol };
  res.json({ ok: true, user: req.session.user });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// ---------- CATEGORIAS ----------
app.get('/api/categorias', (req, res) => {
  const rows = db.prepare('SELECT * FROM categorias ORDER BY nombre').all();
  res.json(rows);
});

// ---------- PRODUCTOS ----------
app.get('/api/productos', (req, res) => {
  const rows = db.prepare(`
    SELECT p.*, c.nombre as categoria, i.cantidad as stock
    FROM productos p
    LEFT JOIN categorias c ON p.categoria_id=c.id
    LEFT JOIN inventario i ON i.producto_id=p.id
  `).all();
  res.json(rows);
});

app.get('/api/productos/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM productos WHERE id=?').get(req.params.id);
  res.json(p);
});

// Crear/editar producto (admin)
app.post('/api/productos', (req, res) => {
  const { nombre, descripcion, precio, categoria_id, sku, imagen, stock } = req.body;
  const info = db.prepare('INSERT INTO productos (nombre,descripcion,precio,categoria_id,sku,imagen) VALUES (?,?,?,?,?,?)')
    .run(nombre, descripcion, precio, categoria_id || null, sku, imagen);
  const pid = info.lastInsertRowid;
  db.prepare('INSERT INTO inventario (producto_id,cantidad) VALUES (?,?)').run(pid, stock || 0);
  res.json({ ok: true, id: pid });
});

app.put('/api/productos/:id', (req,res) => {
  const { nombre, descripcion, precio, categoria_id, sku, imagen, stock } = req.body;
  db.prepare('UPDATE productos SET nombre=?,descripcion=?,precio=?,categoria_id=?,sku=?,imagen=? WHERE id=?')
    .run(nombre, descripcion, precio, categoria_id||null, sku, imagen, req.params.id);
  db.prepare('UPDATE inventario SET cantidad=? WHERE producto_id=?').run(stock || 0, req.params.id);
  res.json({ ok: true });
});

app.delete('/api/productos/:id', (req,res) => {
  db.prepare('DELETE FROM detalle_pedido WHERE producto_id=?').run(req.params.id);
  db.prepare('DELETE FROM inventario WHERE producto_id=?').run(req.params.id);
  db.prepare('DELETE FROM productos WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- CLIENTES ----------
app.get('/api/clientes', (req,res) => {
  const rows = db.prepare('SELECT * FROM clientes ORDER BY nombre').all();
  res.json(rows);
});

app.post('/api/clientes', (req,res) => {
  const { nombre, email, telefono, direccion } = req.body;
  const info = db.prepare('INSERT INTO clientes (nombre,email,telefono,direccion) VALUES (?,?,?,?)')
    .run(nombre,email,telefono,direccion);
  res.json({ ok:true, id: info.lastInsertRowid });
});

// ---------- PEDIDOS / CARRITO ----------
/*
 Endpoint para crear pedido desde carrito:
  POST /api/pedidos
  body: { cliente_id, items: [{ producto_id, cantidad, precio_unitario }, ...] }
*/
app.post('/api/pedidos', (req, res) => {
  const { cliente_id, items } = req.body;
  if (!items || items.length === 0) return res.json({ ok:false, msg:'Carrito vacío' });

  // Calcular total
  let total = 0;
  for (const it of items) total += it.cantidad * it.precio_unitario;

  const info = db.prepare('INSERT INTO pedidos (cliente_id,total) VALUES (?,?)').run(cliente_id || null, total);
  const pedido_id = info.lastInsertRowid;

  const insertDet = db.prepare('INSERT INTO detalle_pedido (pedido_id,producto_id,cantidad,precio_unitario,subtotal) VALUES (?,?,?,?,?)');
  const updateInv = db.prepare('UPDATE inventario SET cantidad = cantidad - ? WHERE producto_id = ?');

  const trx = db.transaction((items) => {
    for (const it of items) {
      insertDet.run(pedido_id, it.producto_id, it.cantidad, it.precio_unitario, it.cantidad * it.precio_unitario);
      // restar stock
      updateInv.run(it.cantidad, it.producto_id);
    }
  });

  try {
    trx(items);
    res.json({ ok: true, pedido_id });
  } catch (e) {
    console.error(e);
    res.json({ ok:false, msg:'Error al crear pedido' });
  }
});

// Listar pedidos
app.get('/api/pedidos', (req,res) => {
  const pedidos = db.prepare('SELECT p.*, c.nombre as cliente FROM pedidos p LEFT JOIN clientes c ON p.cliente_id=c.id ORDER BY p.fecha DESC').all();
  res.json(pedidos);
});

app.get('/api/pedidos/:id', (req,res) => {
  const pedido = db.prepare('SELECT * FROM pedidos WHERE id=?').get(req.params.id);
  const detalles = db.prepare('SELECT d.*, pr.nombre FROM detalle_pedido d LEFT JOIN productos pr ON d.producto_id=pr.id WHERE d.pedido_id=?').all(req.params.id);
  res.json({ pedido, detalles });
});

// Cambiar estado pedido
app.put('/api/pedidos/:id/estado', (req,res) => {
  const { estado } = req.body;
  db.prepare('UPDATE pedidos SET estado=? WHERE id=?').run(estado, req.params.id);
  res.json({ ok: true });
});

// ---------- INVENTARIO ----------
app.get('/api/inventario', (req,res) => {
  const rows = db.prepare(`SELECT i.*, p.nombre FROM inventario i LEFT JOIN productos p ON i.producto_id=p.id`).all();
  res.json(rows);
});

// ---------- INICIO DEL SERVIDOR ----------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor escuchando en http://localhost:${PORT}`));
