const { Model, DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  class Category extends Model {
    static associate(db) {
      Category.belongsTo(db.User, { foreignKey: 'user_id', as: 'user' });
      Category.hasMany(db.Transaction, { foreignKey: 'category_id', as: 'transactions' });
    }
  }

  Category.init({
    user_id: DataTypes.INTEGER,
    name: { type: DataTypes.STRING(60), allowNull: false },
    type: { type: DataTypes.STRING(10), allowNull: false, validate: { isIn: [['income', 'expense']] } },
    color: { type: DataTypes.STRING(9), allowNull: false, defaultValue: '#7C3AED' },
    icon: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'tag' },
    is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'active' },
  }, { sequelize, tableName: 'categories', underscored: true });

  return Category;
};
