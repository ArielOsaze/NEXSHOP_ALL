const supabase = require("../config/db");

const DIRECT_TOKOVOUCHER_BUYER = Object.freeze({
    id: 1,
    fullname: "ariel budi",
    email: "nexshop.my.id@gmail.com"
});

function normalized(value) {
    return String(value || "").trim().toLowerCase();
}

function isAuthorizedDirectTokoVoucherBuyer(user) {
    return Number(user?.id) === DIRECT_TOKOVOUCHER_BUYER.id
        && normalized(user?.fullname) === DIRECT_TOKOVOUCHER_BUYER.fullname
        && normalized(user?.email) === DIRECT_TOKOVOUCHER_BUYER.email
        && normalized(user?.role) === "admin"
        && user?.email_verified === true
        && user?.is_blacklisted !== true;
}

async function requireDirectTokoVoucherBuyer(req, res, next) {
    if (!req.user?.id) {
        return res.status(401).json({ code: "AUTH_REQUIRED", message: "Login Admin diperlukan." });
    }

    try {
        const { data: currentUser, error } = await supabase
            .from("users")
            .select("id, fullname, email, role, email_verified, is_blacklisted")
            .eq("id", req.user.id)
            .maybeSingle();
        if (error) {
            return res.status(503).json({
                code: "DIRECT_TOKOVOUCHER_AUTH_UNAVAILABLE",
                message: "Akses pembelian deposit Tokcer belum dapat diverifikasi."
            });
        }
        if (!isAuthorizedDirectTokoVoucherBuyer(currentUser)) {
            return res.status(403).json({
                code: "DIRECT_TOKOVOUCHER_FORBIDDEN",
                message: "Akses pembelian langsung dari saldo Tokcer ditolak."
            });
        }
        req.directTokoVoucherBuyer = currentUser;
        return next();
    } catch (error) {
        return res.status(503).json({
            code: "DIRECT_TOKOVOUCHER_AUTH_UNAVAILABLE",
            message: "Akses pembelian deposit Tokcer belum dapat diverifikasi."
        });
    }
}

module.exports = {
    DIRECT_TOKOVOUCHER_BUYER,
    isAuthorizedDirectTokoVoucherBuyer,
    requireDirectTokoVoucherBuyer
};
