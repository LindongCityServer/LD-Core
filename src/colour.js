function ldColour(s){
 return s.replace(/[&§]([0-9a-gi-v])/gi,(_,c)=>'§'+c.toLowerCase())
}
