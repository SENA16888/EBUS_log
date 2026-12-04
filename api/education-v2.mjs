import staging from '../server/education/staging.mjs';

// Preserve the original API shape when Vercel forwards a rewrite.
export default function endpoint(req,res) {
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/education-v2'){
    const paths=url.searchParams.getAll('route');
    if(paths.length!==1 || !/^[a-z-]+(?:\/[\w-]+){0,2}$/.test(paths[0])){res.statusCode=404;return res.end();}
    url.pathname='/api/education/'+paths[0];
    url.searchParams.delete('route');
    req.url=url.pathname+url.search;
  }
  return staging(req,res);
}
