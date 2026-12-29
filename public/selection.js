// A selection only changes overlays. Keep the grid, piece images and pointer targets mounted.
export function markSelection(board,selected,targets,dragImage){
 for(const tile of board.querySelectorAll('button[data-s]')){
  tile.classList.toggle('active',tile.dataset.s===selected)
  tile.classList.toggle('target',targets.includes(tile.dataset.s))
  if(tile.style.zIndex&&!tile.contains(dragImage||null)){
   tile.style.zIndex=''
   const image=tile.querySelector('img')
   if(image)image.removeAttribute('style')
  }
 }
}
