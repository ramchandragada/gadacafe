UPDATE items SET description=CASE WHEN description='' THEN 'Special Irani chai.' ELSE description END WHERE id='spl-tea' AND name='Spl. Tea';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Hot brewed coffee.' ELSE description END WHERE id='coffee' AND name='Coffee';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Hot milk, available in single and double portions.' ELSE description END WHERE id='milk-single-double' AND name='Milk (single/double)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Hot malted chocolate milk drink.' ELSE description END WHERE id='bournvita' AND name='Bournvita';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Rich hot cocoa beverage.' ELSE description END WHERE id='hot-chocolate' AND name='Hot Chocolate';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Brewed tea without milk.' ELSE description END WHERE id='black-tea' AND name='Black Tea';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Light brewed green tea.' ELSE description END WHERE id='green-tea' AND name='Green Tea';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Aromatic saffron-infused Irani tea.' ELSE description END WHERE id='irani-saffron-tea' AND name='Irani Saffron Tea';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Flaky puff pastry roll filled with sweet cream.' ELSE description END WHERE id='cream-roll' AND name='Cream Roll';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Bakery sponge cake with apricot.' ELSE description END, tags=CASE WHEN diet='Veg' AND NOT EXISTS(SELECT 1 FROM json_each(tags) WHERE value='check-egg') THEN json_insert(tags,'$[#]','check-egg') ELSE tags END WHERE id='apricot-cake' AND name='Apricot Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Traditional coconut bakery cake.' ELSE description END, tags=CASE WHEN diet='Veg' AND NOT EXISTS(SELECT 1 FROM json_each(tags) WHERE value='check-egg') THEN json_insert(tags,'$[#]','check-egg') ELSE tags END WHERE id='coconut-cake' AND name='Coconut Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Rolled sponge cake with fruit jam filling.' ELSE description END, tags=CASE WHEN diet='Veg' AND NOT EXISTS(SELECT 1 FROM json_each(tags) WHERE value='check-egg') THEN json_insert(tags,'$[#]','check-egg') ELSE tags END WHERE id='jam-roll' AND name='Jam Roll';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Classic Irani mawa (khoya) cake.' ELSE description END WHERE id='mawa-cake' AND name='Mawa Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Sponge cake coated in chocolate and desiccated coconut.' ELSE description END, tags=CASE WHEN diet='Veg' AND NOT EXISTS(SELECT 1 FROM json_each(tags) WHERE value='check-egg') THEN json_insert(tags,'$[#]','check-egg') ELSE tags END WHERE id='lamington-cake' AND name='Lamington Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Traditional Indian shortbread biscuit.' ELSE description END WHERE id='nankatai' AND name='Nankatai';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Traditional Irani semolina and dry-fruit biscuit.' ELSE description END WHERE id='roat' AND name='Roat';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Rich baked chocolate brownie.' ELSE description END, tags=CASE WHEN diet='Veg' AND NOT EXISTS(SELECT 1 FROM json_each(tags) WHERE value='check-egg') THEN json_insert(tags,'$[#]','check-egg') ELSE tags END WHERE id='chocolate-brownie' AND name='Chocolate Brownie';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Assorted packaged bakery items (200 grams pack).' ELSE description END WHERE id='bakery-products-200g' AND name='Bakery Products (200g)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Choose plum, walnut, marble or mawa cake.' ELSE description END WHERE id='plum-walnut-marble-mawa-cake' AND name='Plum / Walnut / Marble / Mawa Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Soft Irani bun slathered with butter.' ELSE description END WHERE id='bun-maska' AND name='Bun Maska';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Soft Irani bun with butter and fruit jam.' ELSE description END WHERE id='bun-maska-jam' AND name='Bun Maska Jam';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Irani bun with butter and cheese.' ELSE description END WHERE id='cheese-bun-maska' AND name='Cheese Bun Maska';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crusty Irani broon bread with butter.' ELSE description END WHERE id='broon-maska' AND name='Broon Maska';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crusty Irani broon bread with butter and fruit jam.' ELSE description END WHERE id='broon-maska-jam' AND name='Broon Maska Jam';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Sliced bread with butter.' ELSE description END WHERE id='bread-butter' AND name='Bread Butter';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Sliced bread with butter and fruit jam.' ELSE description END WHERE id='bread-butter-jam' AND name='Bread Butter Jam';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Classic cold/plain cheese sandwich.' ELSE description END WHERE id='cheese-sandwich' AND name='Cheese Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread slices with butter.' ELSE description END WHERE id='toast-butter' AND name='Toast Butter';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread slices with butter and jam.' ELSE description END WHERE id='toast-butter-jam' AND name='Toast Butter Jam';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread slices drizzled with honey.' ELSE description END WHERE id='toast-honey' AND name='Toast Honey';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread topped with melted cheese.' ELSE description END WHERE id='cheese-toast' AND name='Cheese Toast';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread topped with cheese and green chillies.' ELSE description END WHERE id='chilly-cheese-toast' AND name='Chilly Cheese Toast';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread topped with savoury baked beans.' ELSE description END WHERE id='baked-beans-on-toast' AND name='Baked Beans on Toast';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Choose a plain bun, broon or slice of bread.' ELSE description END WHERE id='bun-broon-slice-bread-plain' AND name='Bun / Broon / Slice Bread (Plain)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Flaky laminated butter croissant.' ELSE description END WHERE id='butter-croissant' AND name='Butter Croissant';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Flaky croissant with chocolate filling.' ELSE description END WHERE id='chocolate-croissant' AND name='Chocolate Croissant';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Flaky savoury croissant with cheese.' ELSE description END WHERE id='cheese-croissant' AND name='Cheese Croissant';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced minced chicken curry, Parsi/Irani style.' ELSE description END WHERE id='chicken-kheema' AND name='Chicken Kheema';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced minced chicken scrambled with egg.' ELSE description END WHERE id='chicken-kheema-gotala' AND name='Chicken Kheema Gotala';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Slow-cooked spiced minced mutton.' ELSE description END WHERE id='mutton-kheema' AND name='Mutton Kheema';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced minced mutton scrambled with egg.' ELSE description END WHERE id='mutton-kheema-gotala' AND name='Mutton Kheema Gotala';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced chicken or mutton kheema topped with sunny-side-up eggs.' ELSE description END WHERE id='kheema-par-edu' AND name='Kheema Par Edu';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description IN ('','Fry or Masala, ₹265') THEN 'Spiced pan-fried or masala lamb brain.' ELSE description END WHERE id='bheja-fry-masala' AND name='Bheja Fry / Masala';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Classic plain beaten-egg omelette.' ELSE description END WHERE id='omelette' AND name='Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Fluffy omelette stuffed with cheese.' ELSE description END WHERE id='cheese-omelette' AND name='Cheese Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Omelette made with egg whites.' ELSE description END WHERE id='egg-white-omelette' AND name='Egg White Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Egg white omelette cooked with onions, tomatoes, chillies & spices.' ELSE description END WHERE id='egg-white-masala-omelette' AND name='Egg White Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced omelette loaded with cooked chicken and masala.' ELSE description END WHERE id='chicken-masala-omelette' AND name='Chicken Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Chicken masala omelette finished with melted cheese.' ELSE description END WHERE id='chicken-cheese-masala-omelette' AND name='Chicken Cheese Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Omelette filled with chicken and cheese.' ELSE description END WHERE id='chicken-cheese-omelette' AND name='Chicken Cheese Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Indian-style omelette with chopped onions, tomatoes, green chillies & coriander.' ELSE description END WHERE id='masala-omelette' AND name='Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Indian-style masala omelette topped with cheese.' ELSE description END WHERE id='masala-cheese-omelette' AND name='Masala Cheese Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Sunny-side-up fried egg.' ELSE description END WHERE id='half-fry' AND name='Half Fry';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Double-sided flipped fried egg (Alta Palti style).' ELSE description END WHERE id='full-fry-alta-palti' AND name='Full Fry (Alta Palti)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Savoury gram-flour pancake.' ELSE description END, diet=CASE WHEN diet='Egg' THEN 'Veg' ELSE diet END WHERE id='veg-omelette' AND name='Veg Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Savoury omelette with cheese.' ELSE description END, diet=CASE WHEN diet='Egg' THEN 'Veg' ELSE diet END WHERE id='veg-cheese-omelette' AND name='Veg Cheese Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced scrambled cottage cheese.' ELSE description END WHERE id='paneer-bhurji' AND name='Paneer Bhurji';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Indian-style spiced scrambled eggs.' ELSE description END WHERE id='egg-bhurji' AND name='Egg Bhurji';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced scrambled eggs enriched with cheese.' ELSE description END WHERE id='cheese-egg-bhurji' AND name='Cheese Egg Bhurji';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced scrambled eggs tossed with shredded/minced chicken.' ELSE description END WHERE id='chicken-bhurji' AND name='Chicken Bhurji';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Chicken and egg bhurji topped with melted cheese.' ELSE description END WHERE id='chicken-cheese-bhurji' AND name='Chicken Cheese Bhurji';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Creamy, mildly spiced Parsi-style scrambled eggs.' ELSE description END WHERE id='akuri-parsi-bhurji' AND name='Akuri (Parsi Bhurji)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Soft, classic Western-style scrambled eggs.' ELSE description END WHERE id='scrambled-eggs' AND name='Scrambled Eggs';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Persian herb omelette with dill and barberries.' ELSE description END WHERE id='kuku-sabzi-irani-omelette-dill-leaves-with-berries' AND name='Kuku Sabzi (Irani Omelette, dill leaves with berries)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Fresh thick cream (malai) served on a plate.' ELSE description END WHERE id='malai-plate' AND name='Malai Plate';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Omelette served inside a soft Irani bun.' ELSE description END WHERE id='bun-omelette' AND name='Bun Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced masala omelette served inside a soft Irani bun.' ELSE description END WHERE id='bun-masala-omelette' AND name='Bun Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Masala omelette and cheese inside an Irani bun.' ELSE description END WHERE id='bun-cheese-masala-omelette' AND name='Bun Cheese Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Buttered Irani bun stuffed with an omelette.' ELSE description END WHERE id='bun-butter-omelette' AND name='Bun Butter Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Irani bun stuffed with a cheese omelette.' ELSE description END WHERE id='bun-cheese-omelette' AND name='Bun Cheese Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Irani bun stuffed with chicken, cheese, and masala omelette.' ELSE description END WHERE id='chicken-cheese-bun-masala-omelette' AND name='Chicken Cheese Bun Masala Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Classic omelette served with sliced bread.' ELSE description END WHERE id='bread-omelette' AND name='Bread Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Buttered bread served with an omelette.' ELSE description END WHERE id='bread-butter-omelette' AND name='Bread Butter Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Bread served with a cheese omelette.' ELSE description END WHERE id='bread-cheese-omelette' AND name='Bread Cheese Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted bread served with an omelette.' ELSE description END WHERE id='toast-omelette' AND name='Toast Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Buttered toast served with an omelette.' ELSE description END WHERE id='toast-butter-omelette' AND name='Toast Butter Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Cheese toast served with an omelette.' ELSE description END WHERE id='cheese-toast-omelette' AND name='Cheese Toast Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Shredded chicken mixed with creamy mayonnaise in bread.' ELSE description END WHERE id='chicken-mayo-sandwich' AND name='Chicken Mayo Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crispy fried pastry pocket filled with spiced minced chicken.' ELSE description END WHERE id='chicken-samosa' AND name='Chicken Samosa';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crispy fried pastry pocket filled with spiced potato & peas.' ELSE description END WHERE id='veg-samosa' AND name='Veg Samosa';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Bread slices dipped in sweet egg batter and pan-fried.' ELSE description END WHERE id='french-toast' AND name='French Toast';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Savoury spiced egg-battered pan-fried bread.' ELSE description END WHERE id='masala-french-toast' AND name='Masala French Toast';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Classic salted golden potato fries.' ELSE description END WHERE id='french-fries' AND name='French Fries';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Golden French fries topped with melted cheese / cheese sauce.' ELSE description END WHERE id='cheese-french-fries' AND name='Cheese French Fries';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Fries tossed in peri-peri seasoning.' ELSE description END WHERE id='peri-peri-fries' AND name='Peri Peri Fries';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Peri-peri seasoned fries topped with cheese.' ELSE description END WHERE id='cheese-peri-peri-fries' AND name='Cheese Peri Peri Fries';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crispy breaded fried chicken strips.' ELSE description END WHERE id='chicken-fingers' AND name='Chicken Fingers';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crispy crumb-fried fish strips.' ELSE description END WHERE id='fish-fingers' AND name='Fish Fingers';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crispy fried fish fingers served alongside French fries.' ELSE description END WHERE id='fish-fingers-chips' AND name='Fish Fingers & Chips';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Two crispy crumb-fried spiced vegetable patties.' ELSE description END WHERE id='veg-cutlet-2-pcs' AND name='Veg Cutlet (2 pcs)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Two vegetable cutlets stuffed with cheese.' ELSE description END WHERE id='veg-cheese-cutlet-2-pcs' AND name='Veg Cheese Cutlet (2 pcs)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Two crispy crumb-fried minced chicken patties.' ELSE description END WHERE id='chicken-cutlet-2-pcs' AND name='Chicken Cutlet (2 pcs)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Two minced chicken cutlets with a melted cheese centre.' ELSE description END WHERE id='chicken-cheese-cutlet-2-pcs' AND name='Chicken Cheese Cutlet (2 pcs)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Two crispy crumb-fried spiced minced mutton patties.' ELSE description END WHERE id='mutton-cutlet-2-pcs' AND name='Mutton Cutlet (2 pcs)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted/grilled Irani bun with butter.' ELSE description END WHERE id='grilled-bun-maska' AND name='Grilled Bun Maska';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled Irani bun with butter and melted cheese.' ELSE description END WHERE id='grilled-cheese-bun-maska' AND name='Grilled Cheese Bun Maska';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Toasted grill sandwich loaded with cheese.' ELSE description END WHERE id='cheese-grilled-sandwich' AND name='Cheese Grilled Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled bun stuffed with omelette and melted cheese.' ELSE description END WHERE id='cheese-grilled-bun-omelette' AND name='Cheese Grilled Bun Omelette';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled sandwich with melted cheese and spicy green chillies.' ELSE description END WHERE id='chilly-cheese-grilled-sandwich' AND name='Chilly Cheese Grilled Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled sandwich stuffed with spiced chicken and cheese.' ELSE description END WHERE id='chicken-cheese-grilled-sandwich' AND name='Chicken Cheese Grilled Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled sandwich filled with creamy chicken mayonnaise.' ELSE description END WHERE id='chicken-mayo-grilled-sandwich' AND name='Chicken Mayo Grilled Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled sandwich with mixed vegetables and melted cheese.' ELSE description END WHERE id='veg-cheese-grilled-sandwich' AND name='Veg Cheese Grilled Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Grilled sandwich with sweet corn kernels and melted cheese.' ELSE description END WHERE id='corn-cheese-grilled-sandwich' AND name='Corn Cheese Grilled Sandwich';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Three-layered club-style toasted vegetable sandwich.' ELSE description END WHERE id='veg-double-decker' AND name='Veg Double Decker';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Three-layered club-style toasted chicken sandwich.' ELSE description END WHERE id='chicken-double-decker' AND name='Chicken Double Decker';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Three-layered club-style toasted spiced mutton sandwich.' ELSE description END WHERE id='mutton-double-decker' AND name='Mutton Double Decker';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Rich, oven-baked Irani-style cheesecake.' ELSE description END WHERE id='irani-baked-cheese-cake' AND name='Irani Baked Cheese Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Coffee-soaked layered mascarpone dessert.' ELSE description END WHERE id='tiramisu' AND name='Tiramisu';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Coffee and chocolate layered dessert.' ELSE description END WHERE id='chocolate-mocha' AND name='Chocolate Mocha';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Light, airy chocolate mousse cake.' ELSE description END WHERE id='irani-mousse-cake' AND name='Irani Mousse Cake';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Banana dessert layered with Nutella hazelnut spread.' ELSE description END WHERE id='banana-nutella' AND name='Banana Nutella';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Classic crimson red velvet cake slice with cream cheese frosting.' ELSE description END WHERE id='red-velvet' AND name='Red Velvet';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Choice of Blueberry or Hazelnut topped cheesecake.' ELSE description END WHERE id='cheese-cake-blueberry-hazelnut' AND name='Cheese Cake (Blueberry / Hazelnut)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Signature silky baked egg custard with dark caramel glaze.' ELSE description END WHERE id='caramel-custard' AND name='Caramel Custard';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Delicate French almond meringue cookie.' ELSE description END WHERE id='macaron' AND name='Macaron';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Crisp tart shell filled with rich dark chocolate ganache.' ELSE description END WHERE id='dark-chocolate-tart' AND name='Dark Chocolate Tart';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Layered filo pastry with nuts and honey/sugar syrup.' ELSE description END WHERE id='irani-baklava' AND name='Irani Baklava';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Assorted box of Irani Baklawa for takeaway/gifting.' ELSE description END WHERE id='irani-baklava-box' AND name='Irani Baklava Box';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Bottled soda.' ELSE description END WHERE id='ardeshir-ardy-s' AND name='Ardeshir (Ardy''s)';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Choice of Ardy''s cumin-spiced masala soda or ginger fizz.' ELSE description END WHERE id='ardy-s-jeera-masala-soda-ginger' AND name='Ardy''s Jeera Masala Soda / Ginger';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Persian mint and lime refresher in regular or large.' ELSE description END WHERE id='irani-shekanjabeen' AND name='Irani Shekanjabeen';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Fresh lime drink in regular or large.' ELSE description END WHERE id='irani-fresh-lime' AND name='Irani Fresh Lime';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Chilled lemon-flavoured brewed iced tea.' ELSE description END WHERE id='lemon-ice-tea' AND name='Lemon Ice Tea';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Chilled blended creamy cold coffee.' ELSE description END WHERE id='cold-coffee' AND name='Cold Coffee';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Rose syrup with water or soda, in regular or large.' ELSE description END WHERE id='rose-sharbat-soda' AND name='Rose Sharbat / Soda';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Bottled drinking water in small or large.' ELSE description END WHERE id='packaged-water' AND name='Packaged Water';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Aromatic slow-cooked vegetable dum biryani.' ELSE description END WHERE id='veg-dum-biryani' AND name='Veg Dum Biryani';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Traditional slow-cooked dum biryani with spiced chicken.' ELSE description END WHERE id='chicken-dum-biryani' AND name='Chicken Dum Biryani';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Traditional slow-cooked dum biryani with tender spiced mutton.' ELSE description END WHERE id='mutton-dum-biryani' AND name='Mutton Dum Biryani';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Boiled eggs simmered in a rich, spiced Irani/Indian onion-tomato gravy.' ELSE description END WHERE id='egg-curry' AND name='Egg Curry';
--> statement-breakpoint
UPDATE items SET description=CASE WHEN description='' THEN 'Spiced egg curry served alongside steamed rice.' ELSE description END WHERE id='egg-curry-with-rice' AND name='Egg Curry with Rice';
--> statement-breakpoint
UPDATE settings SET revision=revision+1 WHERE store_id='solapur';
