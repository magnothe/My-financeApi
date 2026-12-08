process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/myfinance_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
