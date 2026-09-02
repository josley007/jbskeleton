const pageBean = {
  currentPage: 1,
  pageSize: 10,
  totalNum: 0,
  isMore: 0,
  items: [],
};

module.exports = async (
  model,
  query,
  currentPage = 1,
  pageSize = 20,
  sortQuery = { _id: -1 },
  populate = [],
  selection = [],
  isDeleted = false,
) => {
  const offset = pageSize * (currentPage - 1) || 0;
  if (isDeleted) {
    const items = await model.findDeleted(query, selection.length ? selection.join(' ') : null)
      .limit(pageSize)
      .skip(offset)
      .sort(sortQuery)
      .populate(populate);
    const totalNum = await model.countDocumentsDeleted(query);
    return {
      items,
      currentPage,
      pageSize,
      totalNum,
      isMore: totalNum > currentPage * pageSize ? 1 : 0,
    };
  }
  const items = await model.find(query, selection.length ? selection.join(' ') : null)
    .limit(pageSize)
    .skip(offset)
    .sort(sortQuery)
    .populate(populate)
    .lean({ autopopulate: true });
  const totalNum = await model.countDocuments(query);
  return {
    items,
    currentPage,
    pageSize,
    totalNum,
    isMore: totalNum > currentPage * pageSize ? 1 : 0,
  };
};
