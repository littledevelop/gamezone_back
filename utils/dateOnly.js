const getDateInTimeZone = (date, timeZone) => {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-GB", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        })
            .formatToParts(date)
            .map(({ type, value }) => [type, value])
    );

    return `${parts.year}-${parts.month}-${parts.day}`;
};

const getTodayInIndia = () =>
    getDateInTimeZone(new Date(), "Asia/Kolkata");

module.exports = {
    getDateInTimeZone,
    getTodayInIndia,
};
