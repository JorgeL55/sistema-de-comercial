// init_db.js
const Database = require('better-sqlite3');
const db = new Database('database.db');

function run() {
  // Usuarios (admin/empleado)
  db.prepare(`CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    nombre TEXT,
    rol TEXT
  )`).run();

  // Clientes
  db.prepare(`CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT,
    email TEXT,
    telefono TEXT,
    direccion TEXT
  )`).run();

  // Categorias
  db.prepare(`CREATE TABLE IF NOT EXISTS categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT UNIQUE
  )`).run();

  // Productos
  db.prepare(`CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT,
    descripcion TEXT,
    precio REAL,
    categoria_id INTEGER,
    sku TEXT,
    imagen TEXT,
    FOREIGN KEY(categoria_id) REFERENCES categorias(id)
  )`).run();

  // Inventario (stock por producto)
  db.prepare(`CREATE TABLE IF NOT EXISTS inventario (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    producto_id INTEGER,
    cantidad INTEGER,
    FOREIGN KEY(producto_id) REFERENCES productos(id)
  )`).run();

  // Pedidos (encabezado)
  db.prepare(`CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER,
    total REAL,
    fecha TEXT DEFAULT CURRENT_TIMESTAMP,
    estado TEXT DEFAULT 'pendiente',
    FOREIGN KEY(cliente_id) REFERENCES clientes(id)
  )`).run();

  // Detalle de pedido
  db.prepare(`CREATE TABLE IF NOT EXISTS detalle_pedido (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER,
    producto_id INTEGER,
    cantidad INTEGER,
    precio_unitario REAL,
    subtotal REAL,
    FOREIGN KEY(pedido_id) REFERENCES pedidos(id),
    FOREIGN KEY(producto_id) REFERENCES productos(id)
  )`).run();

  // Datos de ejemplo (solo si no existen)
  const countCat = db.prepare('SELECT count(*) as c FROM categorias').get().c;
  if (countCat === 0) {
    const insCat = db.prepare('INSERT INTO categorias (nombre) VALUES (?)');
    insCat.run('Mochilas Urbanas');
    insCat.run('Mochilas Escolares');
    insCat.run('Mochilas Trekking');
  }

  const countProd = db.prepare('SELECT count(*) as c FROM productos').get().c;
  if (countProd === 0) {
    const insProd = db.prepare('INSERT INTO productos (nombre,descripcion,precio,categoria_id,sku,imagen) VALUES (?,?,?,?,?,?)');
    insProd.run('Mochila Urbana Gris', 'Mochila 20L, compartimento laptop', 120.00, 1, 'URB-GR-001', 'imagenes/urbangris.jpg');
    insProd.run('Mochila Escolar Azul', 'Mochila resistente para niños', 80.00, 2, 'ESC-AZ-002', 'imagenes/escolazul.jpg');
    insProd.run('Mochila Trekking 40L', 'Resistente al agua, ideal trekking', 220.00, 3, 'TREK-40-003', 'imagenes/trek40.jpg');

    const insInv = db.prepare('INSERT INTO inventario (producto_id,cantidad) VALUES (?,?)');
    insInv.run(1, 15);
    insInv.run(2, 30);
    insInv.run(3, 10);
  }

  const countUsers = db.prepare('SELECT count(*) as c FROM usuarios').get().c;
  if (countUsers === 0) {
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare('INSERT INTO usuarios (username,password,nombre,rol) VALUES (?,?,?,?)')
      .run('admin', hash, 'Administrador', 'admin');
  }

  console.log('✅ database.db creada y poblada (si era necesario).');
}

run();
