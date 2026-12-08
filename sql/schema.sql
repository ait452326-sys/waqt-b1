CREATE DATABASE IF NOT EXISTS waqt_store CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE waqt_store;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  description TEXT,
  category VARCHAR(80) NOT NULL,
  price DECIMAL(12,2) NOT NULL,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  image_url TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_products_category (category),
  INDEX idx_products_active (is_active)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  total_amount DECIMAL(12,2) NOT NULL,
  status ENUM('Pending','Confirmed','Shipped','Delivered','Cancelled') NOT NULL DEFAULT 'Pending',
  payment_method VARCHAR(50) NOT NULL DEFAULT 'Cash on Delivery',
  shipping_name VARCHAR(120) NOT NULL,
  shipping_phone VARCHAR(40) NOT NULL,
  shipping_address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  product_name VARCHAR(180) NOT NULL,
  unit_price DECIMAL(12,2) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Demo inventory and PKR prices. Replace demo products/prices before going live.
INSERT INTO products (name,slug,description,category,price,stock,image_url) VALUES
('Noir Classic','noir-classic','Minimal black dial with a polished stainless-steel bracelet. A versatile everyday design.','Classic',6499,12,'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=900'),
('Heritage Ivory','heritage-ivory','Ivory dial, slim profile and a black leather-look strap for a timeless formal finish.','Dress',5499,8,'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=900'),
('Midnight Blue','midnight-blue','Deep blue dial with a brushed steel bracelet and clean modern markers.','Classic',7299,6,'https://images.unsplash.com/photo-1539874754764-5a96559165b0?w=900'),
('Forest Sport','forest-sport','Bold dark case, green dial and a comfortable sport strap for everyday wear.','Sport',4599,0,'https://images.unsplash.com/photo-1547996160-81dfa63595aa?w=900'),
('Urban Chrono','urban-chrono','Sport-inspired chronograph styling with a confident stainless-steel finish.','Sport',8999,5,'https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=900'),
('Silver Minimal','silver-minimal','A clean silver-tone timepiece designed to complement every outfit.','Minimal',3999,15,'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=900');
