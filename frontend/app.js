const API_URL = "https://inventorytracker-kqco.onrender.com";

let products = [];
let stockAction = null;
let selectedProduct = null;


// =====================================================
// INITIAL LOAD
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
    loadProducts();
    loadDashboard();
    loadHistory();
});


// =====================================================
// LOAD PRODUCTS
// =====================================================

async function loadProducts() {
    const table = document.getElementById("productsTable");

    try {
        const response = await fetch(`${API_URL}/products`);

        if (!response.ok) {
            throw new Error(`Products API error: ${response.status}`);
        }

        products = await response.json();

        renderProducts(products);

    } catch (error) {
        console.error("Load products error:", error);

        table.innerHTML = `
            <tr>
                <td colspan="8" class="empty">
                    Failed to load products.
                    Make sure FastAPI is running.
                </td>
            </tr>
        `;
    }
}


// =====================================================
// DISPLAY PRODUCTS
// =====================================================

function renderProducts(data) {
    const table = document.getElementById("productsTable");

    table.innerHTML = "";

    if (data.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="8" class="empty">
                    No products found.
                </td>
            </tr>
        `;

        return;
    }

    data.forEach(product => {

        const stockClass =
            product.quantity <= product.low_stock_limit
                ? "low-stock"
                : "normal-stock";

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${product.id}</td>

            <td>
                <strong>${escapeHTML(product.name)}</strong>
            </td>

            <td>
                ${escapeHTML(product.category)}
            </td>

            <td class="stock ${stockClass}">
                ${product.quantity}
            </td>

            <td>
                ₹${Number(product.purchase_price).toFixed(2)}
            </td>

            <td>
                ₹${Number(product.selling_price).toFixed(2)}
            </td>

            <td>
                ₹${(
                product.quantity *
                product.purchase_price
            ).toFixed(2)}
            </td>

            <td>
                <div class="action-buttons">

                    <button
                        class="stock-in"
                        onclick="openStockModal(${product.id}, 'in')"
                    >
                        + Stock
                    </button>

                    <button
                        class="stock-out"
                        onclick="openStockModal(${product.id}, 'out')"
                    >
                        - Stock
                    </button>

                    <button
                        class="delete-btn"
                        onclick="deleteProduct(${product.id})"
                    >
                        Delete
                    </button>

                </div>
            </td>
        `;

        table.appendChild(row);
    });
}


// =====================================================
// ADD PRODUCT
// =====================================================

document
    .getElementById("productForm")
    .addEventListener("submit", async function (event) {

        event.preventDefault();

        const product = {
            name: document.getElementById("name").value.trim(),

            category: document
                .getElementById("category")
                .value
                .trim(),

            quantity: Number(
                document.getElementById("quantity").value
            ),

            purchase_price: Number(
                document.getElementById("purchasePrice").value
            ),

            selling_price: Number(
                document.getElementById("sellingPrice").value
            ),

            low_stock_limit: Number(
                document.getElementById("lowStockLimit").value
            )
        };

        try {

            const response = await fetch(
                `${API_URL}/products`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify(product)
                }
            );

            if (!response.ok) {
                const error = await response.text();
                throw new Error(error);
            }

            showMessage(
                "Product added successfully!",
                "success"
            );

            this.reset();

            document.getElementById("quantity").value = 0;
            document.getElementById("lowStockLimit").value = 5;

            await refreshAll();

        } catch (error) {

            console.error("Add product error:", error);

            showMessage(
                "Failed to add product.",
                "error"
            );
        }
    });


// =====================================================
// STOCK MODAL
// =====================================================

function openStockModal(productId, action) {

    selectedProduct = products.find(
        product => product.id === productId
    );

    if (!selectedProduct) {
        return;
    }

    stockAction = action;

    const modal = document.getElementById("stockModal");

    const title = document.getElementById("modalTitle");

    const productName =
        document.getElementById("modalProductName");

    if (action === "in") {
        title.textContent = "Stock In";
    } else {
        title.textContent = "Stock Out";
    }

    productName.textContent =
        `${selectedProduct.name} — Current stock: ${selectedProduct.quantity}`;

    document.getElementById("stockQuantity").value = "";

    document.getElementById("stockNote").value = "";

    document.getElementById("stockMessage").textContent = "";

    modal.classList.remove("hidden");
}


// =====================================================
// CLOSE STOCK MODAL
// =====================================================

document
    .getElementById("closeModal")
    .addEventListener("click", closeStockModal);


function closeStockModal() {

    document
        .getElementById("stockModal")
        .classList.add("hidden");

    selectedProduct = null;
    stockAction = null;
}


// =====================================================
// CONFIRM STOCK
// =====================================================

document
    .getElementById("confirmStockBtn")
    .addEventListener("click", async () => {

        if (!selectedProduct || !stockAction) {
            return;
        }

        const quantity = Number(
            document.getElementById("stockQuantity").value
        );

        if (!quantity || quantity <= 0) {

            showStockMessage(
                "Enter a valid quantity.",
                "error"
            );

            return;
        }

        if (
            stockAction === "out" &&
            quantity > selectedProduct.quantity
        ) {

            showStockMessage(
                "Stock out quantity is greater than current stock.",
                "error"
            );

            return;
        }

        const endpoint =
            stockAction === "in"
                ? `/products/${selectedProduct.id}/stock-in`
                : `/products/${selectedProduct.id}/stock-out`;

        try {

            const response = await fetch(
                `${API_URL}${endpoint}`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    /*
                     * Backend currently accepts only:
                     * { "quantity": number }
                     *
                     * Note is NOT part of the backend schema yet.
                     */
                    body: JSON.stringify({
                        quantity: quantity
                    })
                }
            );

            if (!response.ok) {

                const errorText =
                    await response.text();

                throw new Error(errorText);
            }

            showStockMessage(
                stockAction === "in"
                    ? "Stock added successfully!"
                    : "Stock removed successfully!",
                "success"
            );

            await refreshAll();

            setTimeout(() => {
                closeStockModal();
            }, 700);

        } catch (error) {

            console.error("Stock operation error:", error);

            showStockMessage(
                "Stock operation failed. Check backend.",
                "error"
            );
        }
    });


// =====================================================
// DELETE PRODUCT
// =====================================================

async function deleteProduct(productId) {

    const confirmed = confirm(
        "Are you sure you want to delete this product?"
    );

    if (!confirmed) {
        return;
    }

    try {

        const response = await fetch(
            `${API_URL}/products/${productId}`,
            {
                method: "DELETE"
            }
        );

        if (!response.ok) {
            const error = await response.text();
            throw new Error(error);
        }

        showMessage(
            "Product deleted successfully.",
            "success"
        );

        await refreshAll();

    } catch (error) {

        console.error("Delete product error:", error);

        showMessage(
            "Failed to delete product.",
            "error"
        );
    }
}


// =====================================================
// DASHBOARD
// =====================================================

async function loadDashboard() {

    try {

        const response =
            await fetch(`${API_URL}/dashboard`);

        if (!response.ok) {
            throw new Error(
                `Dashboard error: ${response.status}`
            );
        }

        const data = await response.json();

        document.getElementById(
            "totalProducts"
        ).textContent =
            data.total_products;

        document.getElementById(
            "totalStock"
        ).textContent =
            data.total_stock;

        document.getElementById(
            "stockValue"
        ).textContent =
            `₹${Number(
                data.total_stock_value
            ).toFixed(2)}`;

        document.getElementById(
            "lowStock"
        ).textContent =
            data.low_stock_products;

    } catch (error) {

        console.error(
            "Dashboard error:",
            error
        );
    }
}


// =====================================================
// STOCK HISTORY
// =====================================================
//
// IMPORTANT:
// Backend does NOT have:
// GET /stock-history
//
// Backend HAS:
// GET /products/{product_id}/stock-history
//
// Therefore we load history separately for every product.
// =====================================================

async function loadHistory() {

    const table =
        document.getElementById("historyTable");

    try {

        if (products.length === 0) {

            table.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No stock history.
                    </td>
                </tr>
            `;

            return;
        }

        const historyRequests = products.map(
            async product => {

                const response = await fetch(
                    `${API_URL}/products/${product.id}/stock-history`
                );

                if (!response.ok) {
                    return [];
                }

                const movements =
                    await response.json();

                return movements.map(movement => ({
                    ...movement,
                    product_name: product.name
                }));
            }
        );

        const historyArrays =
            await Promise.all(historyRequests);

        const history =
            historyArrays.flat();

        // Newest first
        history.sort(
            (a, b) =>
                new Date(b.created_at) -
                new Date(a.created_at)
        );

        table.innerHTML = "";

        if (history.length === 0) {

            table.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No stock history.
                    </td>
                </tr>
            `;

            return;
        }

        history.forEach(item => {

            const row =
                document.createElement("tr");

            row.innerHTML = `
    <td>
        ${item.id}
    </td>

    <td>
        ${item.product_id}
        <br>
        <small>
            ${escapeHTML(item.product_name)}
        </small>
    </td>

    <td>
        <span class="movement-badge ${item.movement_type === "IN"
                    ? "movement-in"
                    : "movement-out"
                }">
            ${escapeHTML(item.movement_type)}
        </span>
    </td>

    <td>
        <strong>
            ${item.quantity}
            </strong>
         </td>

       <td>
          -
          </td>

          <td>
           ${formatDate(item.created_at)}
         </td>
            `;

            table.appendChild(row);
        });

    } catch (error) {

        console.error(
            "Stock history error:",
            error
        );

        table.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    Stock history unavailable.
                </td>
            </tr>
        `;
    }
}


// =====================================================
// SEARCH
// =====================================================

document
    .getElementById("searchInput")
    .addEventListener("input", function () {

        const search =
            this.value
                .toLowerCase()
                .trim();

        const filtered =
            products.filter(product =>

                product.name
                    .toLowerCase()
                    .includes(search)

                ||

                product.category
                    .toLowerCase()
                    .includes(search)
            );

        renderProducts(filtered);
    });


// =====================================================
// REFRESH
// =====================================================

document
    .getElementById("refreshBtn")
    .addEventListener(
        "click",
        refreshAll
    );


async function refreshAll() {

    await loadProducts();

    await loadDashboard();

    await loadHistory();
}


// =====================================================
// MESSAGE
// =====================================================

function showMessage(message, type) {

    const element =
        document.getElementById("message");

    element.textContent = message;

    element.className = type;

    setTimeout(() => {

        element.textContent = "";

        element.className = "";

    }, 3000);
}


function showStockMessage(message, type) {

    const element =
        document.getElementById(
            "stockMessage"
        );

    element.textContent = message;

    element.className = type;
}


// =====================================================
// DATE FORMAT
// =====================================================

function formatDate(date) {

    if (!date) {
        return "-";
    }

    return new Date(date).toLocaleString();
}


// =====================================================
// SECURITY HELPER
// =====================================================

function escapeHTML(value) {

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}