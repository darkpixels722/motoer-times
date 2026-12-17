// Authentication middleware
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    req.session.returnTo = req.originalUrl;
    return res.redirect('/admin/login');
  }
  next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/admin/login');
  }
  if (req.session.user.role !== 'super_admin') {
    return res.status(403).render('admin/error', {
      title: 'Access Denied',
      message: 'This section requires Super Admin privileges.',
      user: req.session.user,
    });
  }
  next();
}

function requireAnyAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/admin/login');
  }
  if (!['super_admin', 'admin'].includes(req.session.user.role)) {
    return res.status(403).render('admin/error', {
      title: 'Access Denied',
      message: 'You do not have permission to access this area.',
      user: req.session.user,
    });
  }
  next();
}

function redirectIfAuth(req, res, next) {
  if (req.session && req.session.user) {
    return res.redirect('/admin/dashboard');
  }
  next();
}

module.exports = { requireAuth, requireSuperAdmin, requireAnyAdmin, redirectIfAuth };
