
from datetime import datetime

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from pydantic import BaseModel

from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    DateTime
)

from sqlalchemy.orm import Session

from database import Base, engine, get_db


# =========================================================
# APP
# =========================================================

app = FastAPI(
    title="Inventory Management System",
    version="1.0.0"
)


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://inventory-tracker-seven-lilac.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================================================
# PRODUCT DATABASE MODEL
# =========================================================

class Product(Base):
    __tablename__ = "products"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    name = Column(
        String,
        nullable=False
    )

    category = Column(
        String,
        nullable=False
    )

    quantity = Column(
        Integer,
        default=0
    )

    purchase_price = Column(
        Float,
        default=0
    )

    selling_price = Column(
        Float,
        default=0
    )

    low_stock_limit = Column(
        Integer,
        default=5
    )


# =========================================================
# STOCK MOVEMENT DATABASE MODEL
# =========================================================

class StockMovement(Base):
    __tablename__ = "stock_movements"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    product_id = Column(
        Integer,
        nullable=False
    )

    movement_type = Column(
        String,
        nullable=False
    )

    quantity = Column(
        Integer,
        nullable=False
    )

    note = Column(
        String,
        nullable=True
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )


# =========================================================
# CREATE DATABASE TABLES
# =========================================================

Base.metadata.create_all(bind=engine)


# =========================================================
# PRODUCT SCHEMAS
# =========================================================

class ProductCreate(BaseModel):
    name: str
    category: str
    quantity: int = 0
    purchase_price: float = 0
    selling_price: float = 0
    low_stock_limit: int = 5


class ProductUpdate(BaseModel):
    name: str
    category: str
    quantity: int
    purchase_price: float
    selling_price: float
    low_stock_limit: int


# =========================================================
# STOCK MOVEMENT SCHEMA
# =========================================================

class StockMovementCreate(BaseModel):
    quantity: int
    note: str = ""


# =========================================================
# HOME
# =========================================================

@app.get("/")
def home():

    return {
        "message": "Inventory Management System is working"
    }


# =========================================================
# API STATUS
# =========================================================

@app.get("/api")
def api_status():

    return {
        "status": "success",
        "message": "Inventory API is running"
    }


# =========================================================
# CREATE PRODUCT
# =========================================================

@app.post("/products")
def create_product(
    product: ProductCreate,
    db: Session = Depends(get_db)
):

    if product.quantity < 0:
        raise HTTPException(
            status_code=400,
            detail="Quantity cannot be negative"
        )

    if product.purchase_price < 0:
        raise HTTPException(
            status_code=400,
            detail="Purchase price cannot be negative"
        )

    if product.selling_price < 0:
        raise HTTPException(
            status_code=400,
            detail="Selling price cannot be negative"
        )

    if product.low_stock_limit < 0:
        raise HTTPException(
            status_code=400,
            detail="Low stock limit cannot be negative"
        )

    new_product = Product(
        name=product.name,
        category=product.category,
        quantity=product.quantity,
        purchase_price=product.purchase_price,
        selling_price=product.selling_price,
        low_stock_limit=product.low_stock_limit
    )

    db.add(new_product)

    db.commit()

    db.refresh(new_product)

    return new_product


# =========================================================
# GET ALL PRODUCTS
# =========================================================

@app.get("/products")
def get_products(
    db: Session = Depends(get_db)
):

    products = (
        db.query(Product)
        .order_by(Product.id.desc())
        .all()
    )

    return products


# =========================================================
# GET ONE PRODUCT
# =========================================================

@app.get("/products/{product_id}")
def get_product(
    product_id: int,
    db: Session = Depends(get_db)
):

    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .first()
    )

    if not product:

        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    return product


# =========================================================
# UPDATE PRODUCT
# =========================================================

@app.put("/products/{product_id}")
def update_product(
    product_id: int,
    product_data: ProductUpdate,
    db: Session = Depends(get_db)
):

    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .first()
    )

    if not product:

        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if product_data.quantity < 0:

        raise HTTPException(
            status_code=400,
            detail="Quantity cannot be negative"
        )

    if product_data.purchase_price < 0:

        raise HTTPException(
            status_code=400,
            detail="Purchase price cannot be negative"
        )

    if product_data.selling_price < 0:

        raise HTTPException(
            status_code=400,
            detail="Selling price cannot be negative"
        )

    if product_data.low_stock_limit < 0:

        raise HTTPException(
            status_code=400,
            detail="Low stock limit cannot be negative"
        )

    product.name = product_data.name
    product.category = product_data.category
    product.quantity = product_data.quantity
    product.purchase_price = product_data.purchase_price
    product.selling_price = product_data.selling_price
    product.low_stock_limit = product_data.low_stock_limit

    db.commit()

    db.refresh(product)

    return product


# =========================================================
# DELETE PRODUCT
# =========================================================

@app.delete("/products/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db)
):

    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .first()
    )

    if not product:

        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    # Delete stock history first
    (
        db.query(StockMovement)
        .filter(
            StockMovement.product_id == product_id
        )
        .delete(
            synchronize_session=False
        )
    )

    db.delete(product)

    db.commit()

    return {
        "message": "Product deleted successfully"
    }


# =========================================================
# STOCK IN
# =========================================================

@app.post("/products/{product_id}/stock-in")
def stock_in(
    product_id: int,
    movement: StockMovementCreate,
    db: Session = Depends(get_db)
):

    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .first()
    )

    if not product:

        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if movement.quantity <= 0:

        raise HTTPException(
            status_code=400,
            detail="Quantity must be greater than 0"
        )

    # Increase stock
    product.quantity += movement.quantity

    # Save movement
    new_movement = StockMovement(
        product_id=product.id,
        movement_type="IN",
        quantity=movement.quantity,
        note=movement.note
    )

    db.add(new_movement)

    db.commit()

    db.refresh(product)

    return {
        "message": "Stock added successfully",
        "product_id": product.id,
        "stock_added": movement.quantity,
        "current_stock": product.quantity
    }


# =========================================================
# STOCK OUT
# =========================================================

@app.post("/products/{product_id}/stock-out")
def stock_out(
    product_id: int,
    movement: StockMovementCreate,
    db: Session = Depends(get_db)
):

    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .first()
    )

    if not product:

        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if movement.quantity <= 0:

        raise HTTPException(
            status_code=400,
            detail="Quantity must be greater than 0"
        )

    if movement.quantity > product.quantity:

        raise HTTPException(
            status_code=400,
            detail=(
                f"Not enough stock. "
                f"Available stock: {product.quantity}"
            )
        )

    # Decrease stock
    product.quantity -= movement.quantity

    # Save movement
    new_movement = StockMovement(
        product_id=product.id,
        movement_type="OUT",
        quantity=movement.quantity,
        note=movement.note
    )

    db.add(new_movement)

    db.commit()

    db.refresh(product)

    return {
        "message": "Stock removed successfully",
        "product_id": product.id,
        "stock_removed": movement.quantity,
        "current_stock": product.quantity
    }


# =========================================================
# STOCK HISTORY
# =========================================================

@app.get("/products/{product_id}/stock-history")
def stock_history(
    product_id: int,
    db: Session = Depends(get_db)
):

    product = (
        db.query(Product)
        .filter(Product.id == product_id)
        .first()
    )

    if not product:

        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    movements = (
        db.query(StockMovement)
        .filter(
            StockMovement.product_id == product_id
        )
        .order_by(
            StockMovement.created_at.desc()
        )
        .all()
    )

    return movements

# =========================================================
# ALL STOCK HISTORY
# =========================================================

@app.get("/stock-history")
def all_stock_history(
    db: Session = Depends(get_db)
):

    movements = (
        db.query(StockMovement)
        .order_by(
            StockMovement.created_at.desc()
        )
        .all()
    )

    return movements
# =========================================================
# DASHBOARD
# =========================================================

@app.get("/dashboard")
def dashboard(
    db: Session = Depends(get_db)
):

    products = (
        db.query(Product)
        .all()
    )

    total_products = len(products)

    total_stock = sum(
        product.quantity
        for product in products
    )

    total_stock_value = sum(
        product.quantity *
        product.purchase_price
        for product in products
    )

    low_stock_products = sum(
        1
        for product in products
        if product.quantity <= product.low_stock_limit
    )

    total_inventory_selling_value = sum(
        product.quantity *
        product.selling_price
        for product in products
    )

    potential_profit = (
        total_inventory_selling_value -
        total_stock_value
    )

    return {
        "total_products": total_products,
        "total_stock": total_stock,
        "total_stock_value": total_stock_value,
        "low_stock_products": low_stock_products,
        "total_inventory_selling_value":
            total_inventory_selling_value,
        "potential_profit":
            potential_profit
    }
