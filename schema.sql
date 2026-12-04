USE cine_en_pareja;

CREATE TABLE partidas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    codigo CHAR(6) NOT NULL UNIQUE,
    estado VARCHAR(20) NOT NULL DEFAULT 'esperando',
    creada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE jugadores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    partida_id INT NOT NULL,
    numero TINYINT NOT NULL,
    token CHAR(36) NOT NULL UNIQUE,
    preferencias TEXT NULL,
    UNIQUE (partida_id, numero),
    FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE
);

CREATE TABLE tarjetas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    partida_id INT NOT NULL,
    posicion SMALLINT NOT NULL,
    tmdb_id INT NOT NULL,
    tipo VARCHAR(5) NOT NULL,
    titulo VARCHAR (255) NOT NULL,
    anio CHAR(4) NULL,
    sinopsis TEXT NULL,
    poster VARCHAR(255) NULL,
    nota DECIMAL (3,1) NULL,
    votos INT NULL,
    UNIQUE (partida_id, posicion),
    UNIQUE (partida_id, tmdb_id),
    FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE
);

CREATE TABLE votos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partida_id INT NOT NULL,
  jugador_id INT NOT NULL,
  tarjeta_id INT NOT NULL,
  ronda TINYINT NOT NULL,
  tipo VARCHAR(10) NOT NULL,
  UNIQUE (jugador_id, tarjeta_id, ronda),
  FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE,
  FOREIGN KEY (jugador_id) REFERENCES jugadores(id) ON DELETE CASCADE,
  FOREIGN KEY (tarjeta_id) REFERENCES tarjetas(id) ON DELETE CASCADE
);

ALTER TABLE partidas
  ADD COLUMN filtros TEXT NULL,
  ADD COLUMN paginas_usadas TINYINT NOT NULL DEFAULT 0; -- MIGRACIÓN

CREATE TABLE rankings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partida_id INT NOT NULL,
  jugador_id INT NOT NULL,
  tarjeta_id INT NOT NULL,
  posicion TINYINT NOT NULL,
  UNIQUE (jugador_id, tarjeta_id),
  UNIQUE (jugador_id, posicion),
  FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE,
  FOREIGN KEY (jugador_id) REFERENCES jugadores(id) ON DELETE CASCADE,
  FOREIGN KEY (tarjeta_id) REFERENCES tarjetas(id) ON DELETE CASCADE
);