exports.up=(pgm)=>{
    pgm.sql(
        `CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
       `);

};

exports.down=(pgm)=>{
    pgm.sql(`DROP TABLE users;`);
};