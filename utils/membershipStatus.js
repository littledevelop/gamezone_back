const isMembershipCurrent = (membership, today) => {
    const expiryDate = String(membership.expiry_date || "").slice(0, 10);

    return (
        membership.status === "active" &&
        /^\d{4}-\d{2}-\d{2}$/.test(expiryDate) &&
        expiryDate >= today
    );
};

module.exports = {
    isMembershipCurrent,
};
