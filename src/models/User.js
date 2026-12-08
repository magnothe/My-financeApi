const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class User extends Model {
    static associate(db) {
      User.hasMany(db.Account, { foreignKey: 'user_id', as: 'accounts' });
      User.hasMany(db.Category, { foreignKey: 'user_id', as: 'categories' });
      User.hasMany(db.Transaction, { foreignKey: 'user_id', as: 'transactions' });
      User.hasMany(db.Transfer, { foreignKey: 'user_id', as: 'transfers' });
      User.hasMany(db.FinancialGoal, { foreignKey: 'user_id', as: 'goals' });
      User.hasMany(db.Budget, { foreignKey: 'user_id', as: 'budgets' });
    }

    /** Nunca expõe a senha (RN003 / proteção de dados pessoais). */
    toJSON() {
      const { password, ...rest } = this.get();
      return rest;
    }
  }

  User.init({
    name: { type: DataTypes.STRING(120), allowNull: false },
    email: {
      type: DataTypes.STRING(160),
      allowNull: false,
      validate: { isEmail: true },
      set(value) { this.setDataValue('email', String(value).trim().toLowerCase()); },
    },
    password: { type: DataTypes.STRING(100), allowNull: false },
    phone: DataTypes.STRING(20),
    birth_date: DataTypes.DATEONLY,
    role: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'user', validate: { isIn: [['user', 'admin']] } },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active', validate: { isIn: [['active', 'inactive']] } },
  }, { sequelize, tableName: 'users', underscored: true });

  return User;
};
