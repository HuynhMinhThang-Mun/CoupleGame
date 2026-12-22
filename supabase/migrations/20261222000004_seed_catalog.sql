-- ============================================================================
-- TOGETHER GARDEN — Migration 0004: Catalog Seed Data & Realtime Publication
-- Idempotent seed data (Vietnamese UI) + minimal Realtime publication tables.
-- ============================================================================

insert into public.items (id, name_vi, category, buy_price, sell_price, unlock_level, description_vi, sort_order) values
  -- Seeds
  ('seed_strawberry', 'Hạt Dâu Tây', 'seed', 15, 0, 1, 'Cây dâu ngọt hồng, lớn nhanh cho người mới.', 10),
  ('seed_carrot', 'Hạt Cà Rốt', 'seed', 12, 0, 1, 'Cà rốt giòn cam rực rỡ.', 11),
  ('seed_wheat', 'Hạt Lúa Mì', 'seed', 10, 0, 1, 'Nguyên liệu làm bánh thơm lừng.', 12),
  ('seed_tomato', 'Hạt Cà Chua', 'seed', 22, 0, 2, 'Cà chua mọng nước trồng chung.', 13),
  ('seed_sunflower', 'Hạt Hướng Dương', 'seed', 30, 0, 2, 'Đóa hoa mang nắng ấm cho khu vườn.', 14),
  ('seed_tulip', 'Hạt Tulip Hồng', 'seed', 36, 0, 3, 'Loài hoa của những lời yêu.', 15),
  ('seed_pumpkin', 'Hạt Bí Ngô', 'seed', 45, 0, 4, 'Bí ngô tròn đầy, bán rất được giá.', 16),
  ('seed_radish', 'Hạt Củ Cải', 'seed', 18, 0, 1, 'Củ cải trắng tinh dễ thương.', 17),

  -- Harvested Crops
  ('crop_strawberry', 'Dâu Tây', 'crop', 0, 28, 1, 'Dâu tây chín đỏ ngọt ngào.', 30),
  ('crop_carrot', 'Cà Rốt', 'crop', 0, 22, 1, 'Cà rốt tươi ngon vừa nhổ.', 31),
  ('crop_wheat', 'Lúa Mì', 'crop', 0, 18, 1, 'Bông lúa mì vàng óng.', 32),
  ('crop_tomato', 'Cà Chua', 'crop', 0, 38, 2, 'Cà chua chín mọng.', 33),
  ('crop_sunflower', 'Hướng Dương', 'crop', 0, 52, 2, 'Hoa hướng dương tỏa nắng.', 34),
  ('crop_tulip', 'Tulip Hồng', 'crop', 0, 64, 3, 'Bó tulip dịu dàng.', 35),
  ('crop_pumpkin', 'Bí Ngô', 'crop', 0, 82, 4, 'Bí ngô mùa thu to tròn.', 36),
  ('crop_radish', 'Củ Cải Trắng', 'crop', 0, 30, 1, 'Củ cải tươi giòn.', 37),

  -- Animal Products
  ('prod_egg', 'Trứng Gà Tươi', 'animal_product', 0, 32, 1, 'Trứng gà vàng ươm từ chuồng trại.', 50),
  ('prod_duck_egg', 'Trứng Vịt', 'animal_product', 0, 44, 2, 'Trứng vịt béo ngậy.', 51),
  ('prod_milk', 'Sữa Bò Tươi', 'animal_product', 0, 65, 2, 'Bình sữa ấm thơm dịu.', 52),
  ('prod_truffle', 'Nấm Truffle', 'animal_product', 0, 95, 3, 'Nấm quý bé lợn tìm được.', 53),
  ('prod_wool', 'Len Cừu Mềm', 'animal_product', 0, 78, 3, 'Cuộn len trắng xốp.', 54),
  ('prod_goat_milk', 'Sữa Dê', 'animal_product', 0, 70, 3, 'Sữa dê bổ dưỡng.', 55),

  -- Crafted Goods
  ('craft_strawberry_jam', 'Mứt Dâu Tình Yêu', 'crafted', 0, 95, 1, 'Chế biến từ 2 Dâu tây tươi.', 70),
  ('craft_bread', 'Bánh Mì Nóng', 'crafted', 0, 78, 1, 'Bánh mì thơm bơ từ Lúa mì & Trứng.', 71),
  ('craft_cake', 'Bánh Kem Dâu', 'crafted', 0, 195, 2, 'Chiếc bánh kỷ niệm ngọt lịm.', 72),
  ('craft_bouquet', 'Bó Hoa Nắng Hồng', 'crafted', 0, 175, 2, 'Kết từ Hướng dương & Tulip.', 73),

  -- Farm Care & Pet Food
  ('fertilizer_organic', 'Phân Bón Hữu Cơ', 'fertilizer', 20, 8, 1, 'Giúp cây lớn nhanh hơn và tăng sản lượng.', 90),
  ('food_biscuit', 'Bánh Quy Thú Cưng', 'pet_food', 18, 8, 1, 'Bữa ăn giòn ngon (+32 No, +10 Vui).', 91),
  ('food_milk', 'Sữa Ấm Bé Cưng', 'pet_food', 24, 10, 1, 'Hồi năng lượng nhẹ nhàng (+26 No, +16 Năng lượng).', 92),
  ('food_gourmet', 'Súp Đặc Biệt', 'pet_food', 40, 18, 2, 'Món ngon thượng hạng (+48 No, +18 Vui).', 93),

  -- Pet Accessories (unlocked by leveling up)
  ('acc_bow_pink', 'Nơ Hồng Pastel', 'accessory', 0, 0, 1, 'Mở khóa khi thú cưng đạt Cấp 2.', 110),
  ('acc_scarf_mint', 'Khăn Choàng Bạc Hà', 'accessory', 0, 0, 1, 'Mở khóa khi thú cưng đạt Cấp 3.', 111),
  ('acc_crown_gold', 'Vương Miện Nhỏ', 'accessory', 0, 0, 1, 'Mở khóa khi thú cưng đạt Cấp 5.', 112),

  -- Shared Home Furniture & Garden Decorations
  ('deco_sofa_cloud', 'Sofa Đám Mây', 'furniture', 140, 40, 1, 'Chiếc sofa kem êm ái cho hai đứa.', 130),
  ('deco_lamp_moon', 'Đèn Mặt Trăng', 'furniture', 95, 30, 1, 'Ánh sáng ấm áp mỗi buổi tối.', 131),
  ('deco_rug_heart', 'Thảm Trái Tim', 'furniture', 80, 25, 1, 'Tấm thảm hồng dịu mắt.', 132),
  ('deco_plant_monstera', 'Chậu Cây Xanh', 'decoration', 65, 20, 1, 'Mang sức sống thiên nhiên vào nhà.', 133),
  ('deco_pet_bed', 'Nệm Ngủ Đám Mây', 'furniture', 110, 30, 1, 'Chiếc nệm êm riêng cho thú cưng.', 134),
  ('deco_bench_wood', 'Ghế Gỗ Kỷ Niệm', 'decoration', 120, 35, 1, 'Góc nhỏ ngắm vườn cùng nhau.', 135),
  ('deco_lantern_garden', 'Đèn Lồng Vườn', 'decoration', 90, 25, 1, 'Lung linh khu vườn ban đêm.', 136),
  ('deco_arch_flower', 'Cổng Hoa Hồng', 'decoration', 220, 65, 2, 'Cổng hoa lãng mạn cho sân vườn.', 137)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  category = excluded.category,
  buy_price = excluded.buy_price,
  sell_price = excluded.sell_price,
  unlock_level = excluded.unlock_level,
  description_vi = excluded.description_vi,
  sort_order = excluded.sort_order;

insert into public.crops (id, name_vi, seed_item_id, harvest_item_id, growth_seconds, water_boost_seconds, fertilize_boost_seconds, yield_min, yield_max, xp_reward, unlock_level, color_hex, sort_order) values
  ('strawberry', 'Dâu Tây', 'seed_strawberry', 'crop_strawberry', 90, 25, 35, 2, 3, 12, 1, '#f46c8e', 1),
  ('carrot', 'Cà Rốt', 'seed_carrot', 'crop_carrot', 60, 15, 25, 2, 3, 10, 1, '#f5924c', 2),
  ('wheat', 'Lúa Mì', 'seed_wheat', 'crop_wheat', 45, 12, 20, 2, 4, 8, 1, '#e8b948', 3),
  ('radish', 'Củ Cải', 'seed_radish', 'crop_radish', 75, 20, 30, 2, 3, 11, 1, '#b8d4be', 4),
  ('tomato', 'Cà Chua', 'seed_tomato', 'crop_tomato', 150, 40, 55, 2, 3, 18, 2, '#ea5c5c', 5),
  ('sunflower', 'Hướng Dương', 'seed_sunflower', 'crop_sunflower', 240, 60, 90, 1, 2, 24, 2, '#f4c53f', 6),
  ('tulip', 'Tulip Hồng', 'seed_tulip', 'crop_tulip', 300, 75, 110, 1, 2, 28, 3, '#f08db8', 7),
  ('pumpkin', 'Bí Ngô', 'seed_pumpkin', 'crop_pumpkin', 420, 90, 140, 1, 2, 36, 4, '#e37f39', 8)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  growth_seconds = excluded.growth_seconds,
  water_boost_seconds = excluded.water_boost_seconds,
  fertilize_boost_seconds = excluded.fertilize_boost_seconds,
  yield_min = excluded.yield_min,
  yield_max = excluded.yield_max,
  xp_reward = excluded.xp_reward,
  unlock_level = excluded.unlock_level,
  color_hex = excluded.color_hex,
  sort_order = excluded.sort_order;

insert into public.recipes (id, name_vi, output_item_id, output_qty, ingredients, coin_cost, xp_reward, unlock_level, category, sort_order) values
  ('recipe_jam', 'Mứt Dâu Tình Yêu', 'craft_strawberry_jam', 1, '[{"item_id":"crop_strawberry","qty":2}]'::jsonb, 8, 22, 1, 'kitchen', 1),
  ('recipe_bread', 'Bánh Mì Nóng', 'craft_bread', 1, '[{"item_id":"crop_wheat","qty":2},{"item_id":"prod_egg","qty":1}]'::jsonb, 10, 24, 1, 'kitchen', 2),
  ('recipe_cake', 'Bánh Kem Dâu', 'craft_cake', 1, '[{"item_id":"crop_strawberry","qty":2},{"item_id":"prod_milk","qty":1},{"item_id":"prod_egg","qty":1}]'::jsonb, 20, 42, 2, 'kitchen', 3),
  ('recipe_bouquet', 'Bó Hoa Nắng Hồng', 'craft_bouquet', 1, '[{"item_id":"crop_sunflower","qty":1},{"item_id":"crop_tulip","qty":1}]'::jsonb, 12, 38, 2, 'workshop', 4)
on conflict (id) do update set
  name_vi = excluded.name_vi,
  ingredients = excluded.ingredients,
  coin_cost = excluded.coin_cost,
  xp_reward = excluded.xp_reward,
  sort_order = excluded.sort_order;

insert into public.couple_questions (id, question_vi, category, sort_order) values
  ('q1', 'Khoảnh khắc nhỏ nào của hai đứa gần đây làm bạn mỉm cười cả ngày?', 'memories', 1),
  ('q2', 'Cuối tuần hoàn hảo của hai đứa sẽ bắt đầu bằng món ăn gì?', 'daily', 2),
  ('q3', 'Nếu cùng xây một ngôi nhà mơ ước, góc nào bạn thích nhất?', 'future', 3),
  ('q4', 'Điều gì ở đối phương khiến bạn thấy bình yên nhất?', 'love', 4),
  ('q5', 'Một chuyến đi ngắn ngày mà bạn muốn rủ người yêu đi ngay lúc này?', 'future', 5),
  ('q6', 'Bài hát nào làm bạn nhớ tới người yêu ngay khi giai điệu vang lên?', 'memories', 6),
  ('q7', 'Nếu thú cưng nhà mình biết nói, nó sẽ khen ai hơn?', 'fun', 7),
  ('q8', 'Bạn thích được ôm, nắm tay hay nhận tin nhắn bất ngờ hơn?', 'love', 8)
on conflict (id) do update set
  question_vi = excluded.question_vi,
  category = excluded.category,
  sort_order = excluded.sort_order;

-- Enable Supabase Realtime ONLY on minimal essential tables
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.couples,
      public.couple_members,
      public.pets,
      public.farm_plots,
      public.farm_animals,
      public.inventories,
      public.decorations,
      public.moods,
      public.messages,
      public.daily_missions,
      public.game_events,
      public.notifications;
  end if;
exception when duplicate_object then
  null;
end $$;
